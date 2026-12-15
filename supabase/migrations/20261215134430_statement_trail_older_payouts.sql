-- A school sees how every shilling moved, and an older Paystack business's
-- payouts reach the books (owner, 2026-12-15): school_statement traces each
-- sale to its payout and each payout to its passes, newest first, with a
-- running "Paystack owes you"; admin_record_payout (su) records a payout of
-- the older business, which the jobs cannot import, and
-- admin_older_payouts_due lists what is still to record; owners are emailed
-- when a bank change is requested or set (bank_change); finance lists read
-- newest first.

SET local check_function_bodies = off;

ALTER TABLE "public"."outbound_emails"
  DROP CONSTRAINT "outbound_emails_kind_check";

CREATE OR REPLACE FUNCTION private.admin_older_payouts_due()
  RETURNS TABLE (
    payee     text,
    school_id uuid,
    school    text,
    reference text,
    paid_at   timestamp with time zone,
    due_kes   numeric
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with older as (
    select p.id, p.school_id, p.provider_ref, coalesce(p.settled_at, p.created_at) as paid_at
      from public.payments as p
     where p.provider = 'paystack' and p.status = 'succeeded'
       and p.provider_ref is not null
       and p.created_at < private.paystack_since()
  ),
  shares as (
    -- What each book's sale put in "due from Paystack" for the payment.
    select o.*, b.school_id as book_school, sum(l.debit_kes) as kes
      from older as o
      join public.journal_lines as l on l.payment_id = o.id
      join public.journal_entries as j on j.id = l.entry_id and j.kind = 'sale'
      join public.ledger_books as b on b.id = j.book_id
      join public.ledger_accounts as a on a.id = l.account_id and a.code = '1020'
     group by o.id, o.school_id, o.provider_ref, o.paid_at, b.school_id
  )
  select case when s.book_school is null then 'driverush' else 'school' end,
         s.book_school, sc.name, s.provider_ref, s.paid_at, s.kes
    from shares as s
    left join public.schools as sc on sc.id = s.book_school
   where s.kes > 0
     and not exists (
       select 1 from public.paystack_settlements as st
        where st.status = 'success'
          and st.school_id is not distinct from s.book_school
          and s.provider_ref = any (st.payment_refs))
   order by s.paid_at desc, s.provider_ref, 1;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_record_payout (
  p_school_id    uuid,
  p_business     text,
  p_paystack_id  text,
  p_settled_on   date,
  p_amount_kes   numeric,
  p_payment_refs text[]
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_since timestamptz := private.paystack_since();
  v_refs text[];
  v_code text;
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.paystack_businesses as b
                  where b.id = btrim(coalesce(p_business, '')) and b.since < v_since) then
    raise exception 'not_an_older_business' using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_paystack_id, '')) !~ '^[0-9]{3,20}$' then
    raise exception 'invalid_payout' using errcode = '22023';
  end if;
  if p_settled_on is null or p_settled_on > private.nairobi_date(now()) then
    raise exception 'future_date' using errcode = 'P0001';
  end if;
  if p_amount_kes is null or p_amount_kes <= 0 or p_amount_kes <> round(p_amount_kes, 2) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if p_school_id is not null and not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select array_agg(distinct btrim(r)) into v_refs
    from unnest(coalesce(p_payment_refs, '{}')) as r
   where nullif(btrim(r), '') is not null;
  if coalesce(array_length(v_refs, 1), 0) = 0 then
    raise exception 'payments_required' using errcode = 'P0001';
  end if;
  -- Every payment it paid out is one of ours, made on the older business,
  -- and (for a school's payout) the school's.
  if exists (
    select 1 from unnest(v_refs) as r
     where not exists (
       select 1 from public.payments as p
        where p.provider = 'paystack' and p.provider_ref = r
          and p.created_at < v_since
          and (p_school_id is null or p.school_id = p_school_id))) then
    raise exception 'unknown_payment' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.paystack_settlements as s
              where s.paystack_id = btrim(p_paystack_id)
                and s.school_id is not distinct from p_school_id) then
    raise exception 'already_recorded' using errcode = 'P0001';
  end if;
  if p_school_id is not null then
    -- The school's subaccount on the older business (the payout came to it).
    select sa.code into v_code from public.school_subaccounts as sa
     where sa.school_id = p_school_id and sa.made_at < v_since
     order by sa.made_at desc limit 1;
    v_code := coalesce(v_code, 'ACCT_older_business');
  end if;
  v_id := private.ledger_record_settlement(
    btrim(p_paystack_id), v_code, p_amount_kes, 0, p_settled_on, 'success', v_refs,
    jsonb_build_object('source', 'by_hand', 'business', btrim(p_business), 'by', auth.uid()));
  if (select s.school_id from public.paystack_settlements as s where s.id = v_id)
       is distinct from p_school_id then
    raise exception 'unknown_payment' using errcode = 'P0001';
  end if;
  perform private.platform_audit('older_payout_recorded', jsonb_build_object(
    'settlement_id', v_id, 'school_id', p_school_id, 'business', btrim(p_business),
    'paystack_id', btrim(p_paystack_id), 'amount_kes', p_amount_kes, 'settled_on', p_settled_on));
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_set_school_payments (
  p_school_id       uuid,
  p_code            text,
  p_subaccount_code text,
  p_bank_label      text,
  p_account_name    text,
  p_is_active       boolean
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_old text;
  v_new text := nullif(btrim(coalesce(p_subaccount_code, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- A bank set by DriveRush itself, with no owner's request and no second
  -- look, is for su only (the pen test, 2026-11-28); admins review the
  -- owner's request instead. A code change is any staff's.
  if v_new is not null and not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select ps.paystack_subaccount_code into v_old
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  insert into public.school_payment_settings as ps (
    school_id, code, price_kes, paystack_subaccount_code, bank_label, account_name,
    is_active, updated_by, reviewed_by, reviewed_at
  ) values (
    p_school_id, upper(btrim(p_code)), greatest(700, private.school_min_price(p_school_id)), v_new,
    nullif(btrim(p_bank_label), ''), nullif(btrim(coalesce(p_account_name, '')), ''),
    coalesce(p_is_active, true), auth.uid(),
    case when v_new is not null then auth.uid() end,
    case when v_new is not null then now() end
  )
  on conflict (school_id) do update
    set code = excluded.code,
        paystack_subaccount_code = coalesce(v_new, ps.paystack_subaccount_code),
        bank_label = case when v_new is not null then excluded.bank_label
                          else ps.bank_label end,
        account_name = case when v_new is not null then excluded.account_name
                            else ps.account_name end,
        reviewed_by = coalesce(excluded.reviewed_by, ps.reviewed_by),
        reviewed_at = coalesce(excluded.reviewed_at, ps.reviewed_at),
        is_active = excluded.is_active,
        updated_by = excluded.updated_by;
  if v_new is not null and v_old is distinct from v_new then
    perform private.email_bank_change(p_school_id, 'set', p_bank_label, p_account_name);
  end if;
  return case when v_new is not null and v_old is distinct from v_new then v_old end;
end;
$function$;

CREATE OR REPLACE FUNCTION private.email_bank_change (
  p_school_id    uuid,
  p_state        text,
  p_bank         text,
  p_account_name text
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_count integer := 0;
  v_to record;
begin
  if p_state not in ('requested', 'set') then
    raise exception 'bad_state' using errcode = '22023';
  end if;
  for v_to in
    select u.email::text as email, s.name
      from public.school_members as m
      join auth.users as u on u.id = m.user_id
      join public.schools as s on s.id = m.school_id
     where m.school_id = p_school_id and m.role = 'owner'
     order by m.created_at, m.id
  loop
    if private.queue_email('bank_change', v_to.email,
         jsonb_build_object(
           'school', v_to.name, 'schoolId', p_school_id,
           'bank', coalesce(nullif(btrim(coalesce(p_bank, '')), ''), 'a bank'),
           'accountName', nullif(btrim(coalesce(p_account_name, '')), ''),
           'state', p_state, 'at', now()),
         p_school_id) is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION private.record_paystack_check (
  p_from         timestamp with time zone,
  p_to           timestamp with time zone,
  p_transactions jsonb,
  p_balance_kes  numeric,
  p_problems     text[],
  p_now          timestamp with time zone DEFAULT now()
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_today date := private.nairobi_date(p_now);
  v_since timestamptz := p_now - interval '30 days';
  -- Before the switch to the current Paystack business, everything was an
  -- older business's: reconciled by hand, never asked of this key.
  v_business timestamptz := private.paystack_since();
  v_issues jsonb := '[]'::jsonb;
  v_count integer;
  v_books numeric(14, 2);
  v_id uuid;
begin
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  if p_transactions is not null and jsonb_typeof(p_transactions) <> 'array' then
    raise exception 'bad_transactions' using errcode = '22023';
  end if;

  -- The payout import's own problems, word for word.
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_build_object('kind', 'job_problem', 'detail', left(btrim(m), 300)) order by m)
      from unnest(coalesce(p_problems, '{}')) as m
     where btrim(m) <> ''), '[]'::jsonb);

  if p_transactions is null then
    v_issues := v_issues || jsonb_build_array(jsonb_build_object(
      'kind', 'paystack_unreachable',
      'detail', 'Paystack''s payments could not be read, so they were not compared.'));
  else
    v_issues := v_issues || coalesce((
      with theirs as (
        -- One row a reference (a paid try wins over a failed one).
        select distinct on (t ->> 'reference')
               t ->> 'reference' as ref,
               lower(coalesce(t ->> 'status', '')) as status,
               (t ->> 'amount_kes')::numeric as amount,
               nullif(t ->> 'fees_kes', '')::numeric as fees,
               upper(coalesce(nullif(t ->> 'currency', ''), 'KES')) as currency,
               (t ->> 'created_at')::timestamptz as created_at
          from jsonb_array_elements(p_transactions) as t
         where nullif(btrim(t ->> 'reference'), '') is not null
           and (t ->> 'created_at')::timestamptz >= v_business
         order by t ->> 'reference', (lower(coalesce(t ->> 'status', '')) = 'success') desc
      ),
      ours as (
        select p.provider_ref as ref, p.status::text as status, p.amount_kes, p.fee_kes, p.created_at,
               sc.name as school
          from public.payments as p
          left join public.schools as sc on sc.id = p.school_id
         where p.provider = 'paystack' and p.provider_ref is not null
           and p.created_at >= v_business
      ),
      found as (
        -- Paystack took the money; DriveRush has it as paid nowhere.
        select case when o.ref is null and th.ref !~ '^dr_' then 'not_ours'
                    when o.ref is null then 'paystack_only'
                    else 'paid_not_settled' end as kind,
               th.ref, th.amount, o.status as ours, th.status as theirs, o.school, th.created_at as at
          from theirs as th
          left join ours as o on o.ref = th.ref
         where th.status = 'success'
           and th.created_at >= p_from and th.created_at < p_to
           and (o.ref is null or o.status not in ('succeeded', 'refunded'))
        union all
        -- DriveRush has it paid; Paystack has no payment for it.
        select 'settled_not_paid', o.ref, o.amount_kes, o.status, coalesce(th.status, 'missing'), o.school, o.created_at
          from ours as o
          left join theirs as th on th.ref = o.ref
         where o.status in ('succeeded', 'refunded')
           and o.created_at >= p_from and o.created_at < p_to
           and coalesce(th.status, 'missing') not in ('success', 'reversed')
        union all
        -- Paystack gave it back; DriveRush still has it paid.
        select 'refunded_at_paystack', o.ref, o.amount_kes, o.status, th.status, o.school, o.created_at
          from ours as o
          join theirs as th on th.ref = o.ref
         where o.status = 'succeeded' and th.status = 'reversed'
           and o.created_at >= p_from and o.created_at < p_to
        union all
        -- Both paid, not the same money.
        select 'amount_differs', o.ref, th.amount, o.amount_kes::text || ' KES', th.amount::text || ' ' || th.currency,
               o.school, o.created_at
          from ours as o
          join theirs as th on th.ref = o.ref
         where o.status in ('succeeded', 'refunded') and th.status in ('success', 'reversed')
           and o.created_at >= p_from and o.created_at < p_to
           and (th.currency <> 'KES' or th.amount is distinct from o.amount_kes::numeric)
        union all
        -- Paystack's fee, to the cent, against ours.
        select 'fee_differs', o.ref, th.fees, o.fee_kes::text, th.fees::text, o.school, o.created_at
          from ours as o
          join theirs as th on th.ref = o.ref
         where o.status in ('succeeded', 'refunded') and th.status in ('success', 'reversed')
           and o.created_at >= p_from and o.created_at < p_to
           and o.fee_kes is not null and th.fees is not null
           and abs(th.fees - o.fee_kes) >= 0.01
      )
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'kind', f.kind, 'reference', f.ref, 'amount_kes', f.amount,
               'ours', f.ours, 'theirs', f.theirs, 'school', f.school))
             order by f.at desc, f.ref, f.kind)
        from found as f), '[]'::jsonb);
  end if;

  -- Every sale paid out: DriveRush's share by a payout to DriveRush, a
  -- school's by a payout to that school, within three working days.
  v_issues := v_issues || coalesce((
    with sales as (
      select p.provider_ref as ref, p.school_id, sc.name as school, p.settled_at,
             p.amount_kes, p.driverush_share_kes, p.school_share_kes, p.fee_kes
        from public.payments as p
        left join public.schools as sc on sc.id = p.school_id
       where p.provider = 'paystack' and p.status = 'succeeded'
         and p.settled_at >= greatest(v_since, v_business) and p.settled_at < p_now
         and p.created_at >= v_business
         and private.working_days_after(private.nairobi_date(p.settled_at), v_today) > 3
    ),
    unpaid as (
      select s.ref, s.settled_at, 'DriveRush' as payee, s.school,
             case when s.school_id is null then s.amount_kes - coalesce(s.fee_kes, 0)
                  else s.driverush_share_kes end as amount
        from sales as s
       where not exists (
         select 1 from public.paystack_settlements as st
          where st.school_id is null and st.status = 'success' and s.ref = any (st.payment_refs))
      union all
      select s.ref, s.settled_at, s.school, s.school, s.school_share_kes - coalesce(s.fee_kes, 0)
        from sales as s
       where s.school_id is not null
         and not exists (
           select 1 from public.paystack_settlements as st
            where st.school_id = s.school_id and st.status = 'success' and s.ref = any (st.payment_refs))
    )
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', 'not_paid_out', 'reference', u.ref, 'payee', u.payee, 'school', u.school,
             'amount_kes', round(u.amount, 2), 'paid_on', private.nairobi_date(u.settled_at)))
           order by u.settled_at desc, u.ref, u.payee)
      from unpaid as u), '[]'::jsonb);

  -- Payouts against their sales.
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', case when cardinality(st.payment_refs) = 0 then 'payout_without_sales' else 'payout_differs' end,
             'payout', st.paystack_id, 'payee', coalesce(sc.name, 'DriveRush'), 'school', sc.name,
             'amount_kes', st.amount_kes, 'expected_kes', st.expected_kes, 'paid_on', st.settled_on))
           order by st.settled_on desc, st.paystack_id)
      from public.paystack_settlements as st
      left join public.schools as sc on sc.id = st.school_id
     where st.status = 'success' and st.settled_on between v_today - 30 and v_today
       and st.imported_at >= v_business
       -- An older business's payout recorded by hand is not this key's.
       and coalesce(st.raw ->> 'source', '') <> 'by_hand'
       and (cardinality(st.payment_refs) = 0
            or (st.expected_kes is not null and abs(st.expected_kes - st.amount_kes) >= 0.01))), '[]'::jsonb);

  -- A runaway guard: 200 listed, the rest counted.
  v_count := jsonb_array_length(v_issues);
  if v_count > 200 then
    v_issues := (select jsonb_agg(e order by n) from jsonb_array_elements(v_issues) with ordinality as x (e, n) where n <= 200)
                || jsonb_build_array(jsonb_build_object('kind', 'and_more', 'count', v_count - 200));
  end if;

  -- "At Paystack" in DriveRush's own book, beside Paystack's balance.
  select coalesce(sum(l.debit_kes - l.credit_kes), 0) into v_books
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = private.ledger_platform_book() and a.code = '1020';

  insert into public.paystack_checks (
    checked_at, window_from, window_to, paystack_payments, paystack_balance_kes,
    books_at_paystack_kes, issues
  ) values (
    p_now, p_from, p_to,
    case when p_transactions is null then null else jsonb_array_length(p_transactions) end,
    round(p_balance_kes, 2), v_books, v_issues
  )
  returning id into v_id;

  if jsonb_array_length(v_issues) > 0 then
    perform private.notify(s.user_id, 'paystack_out_of_step', null,
                           jsonb_build_object('count', least(v_count, 999)),
                           '/console/finance', 'paystack-check:' || v_today::text)
       from private.staff_people() as s;
    update public.paystack_checks set notified = true where id = v_id;
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_request_bank (
  p_school_id       uuid,
  p_actor           uuid,
  p_subaccount_code text,
  p_bank_label      text,
  p_account_name    text
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_slug text;
  v_replaced text;
begin
  select s.slug into v_slug from public.schools as s
   where s.id = p_school_id and s.status in ('setup', 'active');
  if v_slug is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor
                    and m.role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select ps.pending_subaccount_code into v_replaced
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  -- One bank waits for DriveRush's check at a time (a new one replaces it),
  -- and at most five are sent a day.
  if (select count(*) from public.school_audit_events as e
       where e.school_id = p_school_id and e.action = 'bank_sent'
         and e.occurred_at > now() - interval '1 day') >= 5 then
    raise exception 'bank_limit' using errcode = 'P0001';
  end if;
  insert into public.school_payment_settings (
    school_id, code, price_kes, pending_subaccount_code, pending_bank_label,
    pending_account_name, requested_by, requested_at, updated_by
  ) values (
    p_school_id, private.new_pass_code(v_slug), greatest(700, private.school_min_price(p_school_id)),
    btrim(p_subaccount_code), btrim(p_bank_label), nullif(btrim(p_account_name), ''),
    p_actor, now(), p_actor
  )
  on conflict (school_id) do update
    set pending_subaccount_code = excluded.pending_subaccount_code,
        pending_bank_label = excluded.pending_bank_label,
        pending_account_name = excluded.pending_account_name,
        requested_by = excluded.requested_by,
        requested_at = excluded.requested_at,
        review_note = null,
        updated_by = excluded.updated_by;
  perform private.audit(p_school_id, 'bank_sent', p_actor => p_actor);
  perform private.email_bank_change(p_school_id, 'requested', btrim(p_bank_label),
                                    p_account_name);
  return v_replaced;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_student_history (
  p_school_id uuid,
  p_link_id   uuid
)
  RETURNS TABLE (
    event_id    uuid,
    action      public.school_audit_action,
    actor_role  public.audit_actor_role,
    actor_name  text,
    branch_name text,
    detail      jsonb,
    occurred_at timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.school_student_links
                  where id = p_link_id and school_id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
    select e.id, e.action, e.actor_role,
           -- Learners and the system are not named to the school by email.
           case when e.actor_role in ('owner', 'admin', 'staff')
                then coalesce(nullif(btrim(p.full_name), ''), u.email::text)
           end,
           b.name, e.detail, e.occurred_at
      from public.school_audit_events as e
      left join auth.users as u on u.id = e.actor_id
      left join public.profiles as p on p.id = e.actor_id
      left join public.school_branches as b on b.id = e.branch_id
     where e.school_id = p_school_id and e.student_link_id = p_link_id
     order by e.occurred_at desc, e.id desc
     limit 200;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_older_payouts_due()
  RETURNS TABLE (
    payee     text,
    school_id uuid,
    school    text,
    reference text,
    paid_at   timestamp with time zone,
    due_kes   numeric
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.admin_older_payouts_due();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_older_payouts_due"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_record_payout (
  p_school_id    uuid,
  p_business     text,
  p_paystack_id  text,
  p_settled_on   date,
  p_amount_kes   numeric,
  p_payment_refs text[]
)
  RETURNS uuid
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_record_payout(p_school_id, p_business, p_paystack_id, p_settled_on, p_amount_kes, p_payment_refs);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_record_payout"(uuid, text, text, date, numeric, text[]) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.school_statement (
  p_school_id uuid,
  p_month     text
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
  AS $function$
declare
  v_first date;
  v_last date;
  v_book uuid;
begin
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_month' using errcode = '22023';
  end if;
  v_first := (p_month || '-01')::date;
  v_last := (v_first + interval '1 month' - interval '1 day')::date;
  select b.id into v_book from public.ledger_books as b where b.school_id = p_school_id;
  if v_book is null then
    return null;
  end if;

  return (
    with earned as (
      -- The month's payments (Nairobi's month): whose they were, and the
      -- self-enrolment fee a learner who joined by themselves paid on top.
      select e.payment_id, e.learner_email, e.self_enrol_fee_kes
        from public.school_earnings(
               p_school_id, null,
               v_first::timestamp at time zone 'Africa/Nairobi',
               (v_last + 1)::timestamp at time zone 'Africa/Nairobi') as e
    ),
    entries as (
      select j.id, j.entry_date, j.posted_at, j.kind, j.source_type, j.source_id,
             (array_agg(l.payment_id order by l.debit_kes desc, a.code)
                filter (where l.payment_id is not null))[1] as payment_id,
             (array_agg(l.branch_id order by l.debit_kes desc, a.code)
                filter (where l.branch_id is not null))[1] as branch_id,
             coalesce(sum(l.credit_kes) filter (where a.code = '4010'), 0) as paid,
             coalesce(sum(l.debit_kes) filter (where a.code = '5010'), 0) as driverush_fee,
             -- Paystack's fee less the part of a self-enrolment fee DriveRush
             -- left for it (4020): what the school's share bore.
             coalesce(sum(l.debit_kes) filter (where a.code = '5020'), 0)
               - coalesce(sum(l.credit_kes) filter (where a.code = '4020'), 0) as paystack_fee,
             coalesce(sum(l.debit_kes - l.credit_kes) filter (where a.code = '1020'), 0) as to_you,
             coalesce(sum(l.debit_kes) filter (where a.code = '1010'), 0) as to_bank
        from public.journal_entries as j
        join public.journal_lines as l on l.entry_id = j.id
        join public.ledger_accounts as a on a.id = l.account_id
       where j.book_id = v_book
         and j.entry_date between v_first and v_last
       group by j.id, j.entry_date, j.posted_at, j.kind, j.source_type, j.source_id
    ),
    due as (
      select
        coalesce((select t.balance_kes from public.ledger_trial_balance(v_book, v_first - 1) as t
                   where t.code = '1020'), 0) as opening,
        coalesce((select t.balance_kes from public.ledger_trial_balance(v_book, v_last) as t
                   where t.code = '1020'), 0) as closing
    ),
    rows as (
      select r.*,
             coalesce(x.learner_email, '') as learner,
             case when r.kind = 'sale' and r.payment_id is not null
                  then coalesce(x.self_enrol_fee_kes, 0) else 0 end as self_fee,
             p.provider_ref as reference,
             p.deal_percent as percent,
             -- The payout that paid this pass to the school's bank.
             paid_by.paystack_id as paid_out_by,
             paid_by.settled_on as paid_out_on,
             st.paystack_id as payout_id,
             coalesce(array_length(st.payment_refs, 1), 0) as payout_passes,
             st.expected_kes as payout_expected,
             coalesce(st.raw ->> 'source', '') = 'by_hand' as by_hand,
             case when st.id is null then null
                  when st.subaccount_code = ps.paystack_subaccount_code then ps.bank_label
                  else null end as bank,
             (select d.opening from due as d)
               + sum(r.to_you) over (order by r.entry_date, r.posted_at, r.id
                                     rows between unbounded preceding and current row) as owed_after
        from entries as r
        left join earned as x on x.payment_id = r.payment_id
        left join public.payments as p on p.id = r.payment_id and r.kind = 'sale'
        left join lateral (
          select s.paystack_id, s.settled_on
            from public.paystack_settlements as s
           where p.provider_ref is not null
             and s.school_id = p_school_id and s.status = 'success'
             and p.provider_ref = any (s.payment_refs)
           order by s.settled_on limit 1) as paid_by on true
        left join public.paystack_settlements as st
          on r.source_type = 'settlement' and st.id = r.source_id
        left join public.school_payment_settings as ps on ps.school_id = p_school_id
    ),
    sales as (
      select * from rows where kind = 'sale'
    )
    select jsonb_build_object(
      'opening', d.opening,
      'closing', d.closing,
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', r.id, 'date', r.entry_date, 'kind', r.kind,
                 'learner', r.learner, 'branchId', r.branch_id,
                 'paid', r.paid, 'driverushFee', r.driverush_fee,
                 'paystackFee', r.paystack_fee, 'toYou', r.to_you,
                 'toBank', r.to_bank, 'selfEnrolFee', r.self_fee,
                 'reference', r.reference, 'percent', r.percent,
                 'paidOutBy', r.paid_out_by, 'paidOutOn', r.paid_out_on,
                 'payoutId', r.payout_id, 'payoutPasses', r.payout_passes,
                 'payoutExpected', r.payout_expected, 'byHand', r.by_hand,
                 'bank', r.bank, 'owedAfter', r.owed_after)
                 order by r.entry_date desc, r.posted_at desc, r.id desc)
          from rows as r), '[]'::jsonb),
      'totals', (
        select jsonb_build_object(
                 'sold', (select count(*) from sales),
                 'paid', (select coalesce(sum(paid), 0) from sales),
                 'driverushFee', (select coalesce(sum(driverush_fee), 0) from sales),
                 'paystackFee', (select coalesce(sum(paystack_fee), 0) from sales),
                 'toYou', (select coalesce(sum(to_you), 0) from sales),
                 'toBank', (select coalesce(sum(to_bank), 0) from rows))),
      'byBranch', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'branchId', b.branch_id, 'sold', b.sold, 'paid', b.paid, 'toYou', b.to_you)
                 order by b.first_day, b.first_posted)
          from (select s.branch_id, count(*) as sold, sum(s.paid) as paid,
                       sum(s.to_you) as to_you, min(s.entry_date) as first_day,
                       min(s.posted_at) as first_posted
                  from sales as s
                 group by s.branch_id) as b), '[]'::jsonb))
      from due as d
  );
end;
$function$;

ALTER TABLE "public"."outbound_emails"
  ADD CONSTRAINT "outbound_emails_kind_check"
    CHECK
    ((kind = ANY (ARRAY['student_invite'::text, 'student_released'::text, 'invite_withdrawn'::text, 'admin_invite'::text, 'admin_removed'::text, 'owner_invite'::text,
    'bank_decision'::text, 'bank_change'::text, 'deal_notice'::text, 'welcome_learner'::text, 'welcome_owner'::text, 'welcome_admin'::text])));

COMMENT ON FUNCTION "private"."admin_older_payouts_due"() IS 'Every share of an older Paystack business''s payment that no recorded payout has paid yet (staff).';

COMMENT ON FUNCTION "private"."admin_record_payout"(uuid, text, text, date, numeric, text[]) IS 'su records a payout an older Paystack business made (the jobs cannot import it), posted as an imported payout is.';

COMMENT ON FUNCTION "private"."email_bank_change"(uuid, text, text, text) IS 'Queues a bank change (sent by an owner, or set by DriveRush) to every owner of the school.';

COMMENT ON FUNCTION "public"."admin_older_payouts_due"() IS 'What an older Paystack business still has to have recorded (wrapper of private.admin_older_payouts_due).';

COMMENT ON FUNCTION "public"."admin_record_payout"(uuid, text, text, date, numeric, text[]) IS 'su records a payout an older Paystack business made (wrapper of private.admin_record_payout).';

REVOKE ALL ON FUNCTION "private"."admin_older_payouts_due"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_older_payouts_due"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_older_payouts_due"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_older_payouts_due"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_older_payouts_due"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_record_payout"(uuid, text, text, date, numeric, text[]) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_record_payout"(uuid, text, text, date, numeric, text[]) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_record_payout"(uuid, text, text, date, numeric, text[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_record_payout"(uuid, text, text, date, numeric, text[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_record_payout"(uuid, text, text, date, numeric, text[]) TO "service_role";

REVOKE ALL ON FUNCTION "private"."email_bank_change"(uuid, text, text, text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."email_bank_change"(uuid, text, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_bank_change"(uuid, text, text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_bank_change"(uuid, text, text, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_older_payouts_due"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_older_payouts_due"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_older_payouts_due"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_older_payouts_due"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_record_payout"(uuid, text, text, date, numeric, text[]) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_record_payout"(uuid, text, text, date, numeric, text[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_record_payout"(uuid, text, text, date, numeric, text[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_record_payout"(uuid, text, text, date, numeric, text[]) TO "service_role";
