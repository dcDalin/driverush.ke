-- DriveRush moves from Gonasi's Starter Business on Paystack (1556840) to
-- Gonasi Systems' registered business (2142058), which pays Gonasi Systems'
-- own bank (owner, 2026-12-15). The payments function's key became
-- 2142058's at 15:36 Nairobi (npm run setup:production). Paystack moves
-- nothing between businesses, so what DriveRush recorded before then is
-- 1556840's: the check against Paystack leaves it out, the jobs stop asking
-- about its subaccounts, and a school on a 1556840 bank takes no payments
-- until its bank is set again. Pending money there is reconciled by hand
-- (docs/schools/payments.md, Moving Paystack business).

SET local check_function_bodies = off;

CREATE TABLE "public"."paystack_businesses" (
  "id"    text                     NOT NULL,
  "label" text                     NOT NULL,
  "since" timestamp with time zone NOT NULL,
  CONSTRAINT "paystack_businesses_id_check" CHECK ((id ~ '^[0-9]{3,12}$'::text)),
  CONSTRAINT "paystack_businesses_label_check" CHECK (((char_length(label) >= 2) AND (char_length(label) <= 80))),
  CONSTRAINT "paystack_businesses_pkey" PRIMARY KEY (id),
  CONSTRAINT "paystack_businesses_since_key" UNIQUE (since)
);

ALTER TABLE "public"."paystack_businesses"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."paystack_businesses" FROM "anon", "authenticated";

CREATE OR REPLACE FUNCTION private.admin_paystack_check()
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
             'checked_at', c.checked_at, 'window_from', c.window_from, 'window_to', c.window_to,
             'paystack_payments', c.paystack_payments,
             'paystack_balance_kes', c.paystack_balance_kes,
             'books_at_paystack_kes', c.books_at_paystack_kes,
             'ok', c.ok, 'issues', c.issues,
             'business', (select b.id from public.paystack_businesses as b order by b.since desc limit 1),
             'business_since', nullif(private.paystack_since(), '-infinity'::timestamptz))
      from public.paystack_checks as c
     order by c.checked_at desc
     limit 1);
end;
$function$;

CREATE OR REPLACE FUNCTION private.payout_accounts()
  RETURNS text[]
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select coalesce(array_agg(distinct s.paystack_subaccount_code order by s.paystack_subaccount_code), '{}')
    from public.school_payment_settings as s
   where s.paystack_subaccount_code is not null
     and s.paystack_subaccount_code not like 'ACCT\_demo\_%'
     -- The current Paystack business's only: its key cannot ask about
     -- another's (owner, 2026-12-15).
     and private.subaccount_is_current(s.paystack_subaccount_code);
$function$;

CREATE OR REPLACE FUNCTION private.paystack_expected (
  p_school_id uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    code          text,
    school_id     uuid,
    role          text,
    want_active   boolean,
    percent       integer,
    business_name text,
    contact_email text,
    contact_name  text,
    contact_phone text,
    school_code   text,
    split_percent integer,
    active        boolean,
    is_verified   boolean,
    applied_hash  text,
    checked_at    timestamp with time zone,
    made_at       timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select sa.code,
         sa.school_id,
         case when sa.code = ps.paystack_subaccount_code then 'live'
              when sa.code = ps.pending_subaccount_code then 'pending'
              else 'retired' end,
         coalesce(sa.code = ps.paystack_subaccount_code or sa.code = ps.pending_subaccount_code, false),
         d.percent,
         d.business_name,
         d.contact_email,
         d.contact_name,
         d.contact_phone,
         d.school_code,
         sa.split_percent,
         sa.active,
         sa.is_verified,
         sa.applied_hash,
         sa.checked_at,
         sa.made_at
    from public.school_subaccounts as sa
    left join public.school_payment_settings as ps on ps.school_id = sa.school_id
    cross join lateral private.paystack_school_details(sa.school_id) as d
   where (p_school_id is null or sa.school_id = p_school_id)
     -- An older Paystack business's subaccounts are out of the key's reach
     -- (owner, 2026-12-15: paystack_businesses).
     and sa.made_at >= private.paystack_since()
   order by sa.school_id, sa.made_at;
$function$;

CREATE OR REPLACE FUNCTION private.paystack_since()
  RETURNS timestamp WITH time zone
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select coalesce(max(since), '-infinity'::timestamptz) from public.paystack_businesses;
$function$;

CREATE OR REPLACE FUNCTION private.paystack_sweep_due()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select exists (
           select 1 from public.school_payment_settings as ps
            where ps.paystack_sync_requested_at is not null)
      or exists (
           select 1
             from public.school_subaccounts as sa
             left join public.school_payment_settings as ps on ps.school_id = sa.school_id
            where (sa.active is distinct from false
                   or sa.code = ps.paystack_subaccount_code
                   or sa.code = ps.pending_subaccount_code)
              and sa.made_at >= private.paystack_since()
              and (sa.checked_at is null or sa.checked_at < now() - interval '14 minutes'));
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
             order by f.at, f.ref, f.kind)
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
           order by u.settled_at, u.ref, u.payee)
      from unpaid as u), '[]'::jsonb);

  -- Payouts against their sales.
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', case when cardinality(st.payment_refs) = 0 then 'payout_without_sales' else 'payout_differs' end,
             'payout', st.paystack_id, 'payee', coalesce(sc.name, 'DriveRush'), 'school', sc.name,
             'amount_kes', st.amount_kes, 'expected_kes', st.expected_kes, 'paid_on', st.settled_on))
           order by st.settled_on, st.paystack_id)
      from public.paystack_settlements as st
      left join public.schools as sc on sc.id = st.school_id
     where st.status = 'success' and st.settled_on between v_today - 30 and v_today
       and st.imported_at >= v_business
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

CREATE OR REPLACE FUNCTION private.school_takes_payments (
  p_school_id uuid
)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select exists (
    select 1 from public.school_payment_settings as ps
     where ps.school_id = p_school_id
       and ps.is_active
       and ps.paystack_subaccount_code is not null
       -- A bank on an older Paystack business is set again first
       -- (owner, 2026-12-15: paystack_businesses).
       and private.subaccount_is_current(ps.paystack_subaccount_code)
  );
$function$;

CREATE OR REPLACE FUNCTION private.subaccount_is_current (
  p_code text
)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select not exists (
    select 1 from public.school_subaccounts as sa
     where sa.code = p_code and sa.made_at < private.paystack_since());
$function$;

CREATE POLICY "paystack_businesses: clients no access" ON "public"."paystack_businesses"
  FOR ALL
  TO "anon", "authenticated"
  USING (false)
  WITH CHECK (false);

COMMENT ON FUNCTION "private"."paystack_since"() IS 'From when the payments function''s key is the current Paystack business''s.';

COMMENT ON FUNCTION "private"."subaccount_is_current"(text) IS 'Whether a school subaccount belongs to the current Paystack business.';

COMMENT ON TABLE "public"."paystack_businesses" IS 'The Paystack businesses DriveRush has used and from when; the latest is the one its key is for.';

REVOKE ALL ON FUNCTION "private"."paystack_since"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."paystack_since"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_since"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_since"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."subaccount_is_current"(text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."subaccount_is_current"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."subaccount_is_current"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."subaccount_is_current"(text) TO "service_role";

REVOKE ALL ON TABLE "public"."paystack_businesses" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_businesses" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_businesses" TO "service_role";

-- The switch is data.

insert into public.paystack_businesses (id, label, since) values

  ('1556840', 'Gonasi (Starter Business)', '-infinity'),

  ('2142058', 'Gonasi Systems, trading as DriveRush', timestamptz '2026-12-15 12:36:00+00');
