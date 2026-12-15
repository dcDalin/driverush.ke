-- ===================================================
-- FUNCTIONS: the ledger for DriveRush staff and school owners
-- ===================================================
-- Writes are DriveRush su's alone (adjusting entries, reversals, closing
-- and reopening months). Reads are security invoker: row level security on
-- the ledger tables decides the book (staff every book, a school's owner
-- their school's, nobody else any).

-- An adjusting entry by hand: it must balance, needs a reason, and is never
-- dated in a closed month. Lines as private.post_entry takes them.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_post_adjustment(
  p_book_id uuid,
  p_entry_date date,
  p_memo text,
  p_lines jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ledger_books where id = p_book_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(p_memo, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_entry_date > private.nairobi_date(now()) then
    raise exception 'future_date' using errcode = 'P0001';
  end if;
  v_entry := private.post_entry(
    p_book_id, p_entry_date, 'adjustment', btrim(p_memo), 'manual', null,
    'manual:' || gen_random_uuid(), p_lines, auth.uid());
  if v_entry is null then
    raise exception 'ledger_unbalanced' using errcode = 'P0001';
  end if;
  return v_entry;
end;
$$;

-- Reverses an entry: the same lines on the other side, today, once.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_reverse_entry(p_entry_id uuid, p_memo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.journal_entries;
  v_lines jsonb;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_entry from public.journal_entries where id = p_entry_id;
  if v_entry.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_entry.kind = 'reversal' then
    raise exception 'cannot_reverse_reversal' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_memo, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object(
           'code', a.code, 'debit', l.credit_kes, 'credit', l.debit_kes,
           'payment_id', l.payment_id, 'branch_id', l.branch_id,
           'learner_user_id', l.learner_user_id))
    into v_lines
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.entry_id = p_entry_id;
  return private.post_entry(
    v_entry.book_id, private.nairobi_date(now()), 'reversal', btrim(p_memo), 'entry',
    p_entry_id, 'reversal:' || p_entry_id, v_lines, auth.uid(), p_entry_id);
end;
$$;

-- Closes a month: no entry may be dated inside it after this.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_close_period(p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_month >= date_trunc('month', private.nairobi_date(now()))::date then
    raise exception 'month_not_over' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 2 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  insert into public.ledger_periods (month, closed_at, closed_by, close_reason)
  values (v_month, now(), auth.uid(), btrim(p_reason))
  on conflict (month) do update
    set closed_at = now(), closed_by = auth.uid(), close_reason = btrim(p_reason),
        updated_at = now()
  where public.ledger_periods.closed_at is null;
end;
$$;

-- Opens a closed month again, with the reason kept.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_reopen_period(p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  update public.ledger_periods
     set closed_at = null, reopened_at = now(), reopened_by = auth.uid(),
         reopen_reason = btrim(p_reason), updated_at = now()
   where month = date_trunc('month', p_month)::date and closed_at is not null;
  if not found then
    raise exception 'not_closed' using errcode = 'P0001';
  end if;
end;
$$;

-- What a refund needs from Paystack: the payment's reference, handed only to
-- DriveRush su (read live from user_roles, so a revoked su is refused at
-- once, whatever their session token says), and only for a settled payment
-- of DriveRush's own pass: a pass bought through a school is never refunded
-- by DriveRush (owner, 2026-11-30).
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: Edge Function payments (/refund, as the console's su), then Paystack
create or replace function private.admin_refund_reference(p_payment_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.payments;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v from public.payments as p where p.id = p_payment_id;
  if v.id is null or v.status <> 'succeeded' or v.provider_ref is null then
    raise exception 'not_refundable' using errcode = 'P0001';
  end if;
  if v.school_id is not null then
    raise exception 'school_pass_not_refunded' using errcode = 'P0001';
  end if;
  return v.provider_ref;
end;
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console's Refund (session)
create or replace function public.admin_refund_reference(p_payment_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_refund_reference(p_payment_id);
$$;

-- The trial balance of a book on a date: every account's debits, credits
-- and balance (on its normal side). Rows the caller may not read are not
-- counted (row level security), so another book comes back empty.
--
-- Access:  authenticated (staff: any book; a school owner: their school's)
-- Guard:   public (security invoker: row level security picks the book)
-- Callers: DriveRush console, school dashboard (session)
create or replace function public.ledger_trial_balance(p_book_id uuid, p_as_of date)
returns table (
  code text,
  name text,
  type public.ledger_account_type,
  normal_side public.ledger_side,
  debit_kes numeric,
  credit_kes numeric,
  balance_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.code, a.name, a.type, a.normal_side,
         coalesce(sum(l.debit_kes), 0), coalesce(sum(l.credit_kes), 0),
         case when a.normal_side = 'debit'
              then coalesce(sum(l.debit_kes), 0) - coalesce(sum(l.credit_kes), 0)
              else coalesce(sum(l.credit_kes), 0) - coalesce(sum(l.debit_kes), 0) end
    from public.ledger_accounts as a
    left join public.journal_lines as l
      on l.account_id = a.id
     and exists (select 1 from public.journal_entries as e
                  where e.id = l.entry_id and e.entry_date <= p_as_of)
   where a.book_id = p_book_id
   group by a.id, a.code, a.name, a.type, a.normal_side
   order by a.code;
$$;

-- Every account's movements per month (the income statement by month, and
-- the activity behind each balance).
--
-- Access:  authenticated (staff: any book; a school owner: their school's)
-- Guard:   public (security invoker: row level security picks the book)
-- Callers: DriveRush console, school dashboard (session)
create or replace function public.ledger_monthly(p_book_id uuid, p_from date, p_to date)
returns table (
  month date,
  code text,
  name text,
  type public.ledger_account_type,
  debit_kes numeric,
  credit_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select date_trunc('month', e.entry_date)::date, a.code, a.name, a.type,
         sum(l.debit_kes), sum(l.credit_kes)
    from public.journal_lines as l
    join public.journal_entries as e on e.id = l.entry_id
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = p_book_id and e.entry_date between p_from and p_to
   group by 1, a.code, a.name, a.type
   order by 1, a.code;
$$;

-- A payout an older Paystack business made, recorded by hand (owner,
-- 2026-12-15: DriveRush moved from 1556840 to 2142058, and the payments
-- function's key cannot ask the old business about its payouts). The su
-- copies it from that business's dashboard: its number, day, amount and the
-- payments it paid out. It is recorded and posted exactly as an imported
-- payout is (private.ledger_record_settlement: cash from Paystack to the
-- bank, checked against its sales), so the school's statement shows "Paid
-- to your bank" and not a debt Paystack no longer has. Only for a business
-- older than the current one, only for payments made before the switch,
-- and each payout once. A payout the import saw before the switch while
-- Paystack still had it pending (it never saw it paid) is completed: it is
-- the one payout not yet in the books, and posting it is what was left
-- (owner, 2026-12-15). Returns the payout's id.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_record_payout(
  p_school_id uuid,
  p_business text,
  p_paystack_id text,
  p_settled_on date,
  p_amount_kes numeric,
  p_payment_refs text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := private.paystack_since();
  v_refs text[];
  v_code text;
  v_id uuid;
  v_was text;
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
  -- Only a paid payout is in the books; a pending one is completed below
  -- (ledger_record_settlement brings it up to date and posts it once).
  select s.status into v_was from public.paystack_settlements as s
   where s.paystack_id = btrim(p_paystack_id)
     and s.school_id is not distinct from p_school_id;
  if v_was = 'success' then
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
    'paystack_id', btrim(p_paystack_id), 'amount_kes', p_amount_kes, 'settled_on', p_settled_on,
    'was', v_was));
  return v_id;
end;
$$;

-- What an older Paystack business still has to have recorded (owner,
-- 2026-12-15): every share of a payment it took that no payout in the
-- books has paid yet, the school's and DriveRush's apart, with what the
-- book says Paystack owes for it. The jobs cannot import those payouts
-- (the key is the current business's), so this is the su's list to copy
-- from the older business's dashboard into "Record an older payout" until
-- it is empty.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_older_payouts_due()
returns table (
  payee text,
  school_id uuid,
  school text,
  reference text,
  paid_at timestamptz,
  due_kes numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- Public wrappers for the su writes.

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_post_adjustment(
  p_book_id uuid,
  p_entry_date date,
  p_memo text,
  p_lines jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_post_adjustment(p_book_id, p_entry_date, p_memo, p_lines);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_older_payouts_due()
returns table (
  payee text,
  school_id uuid,
  school text,
  reference text,
  paid_at timestamptz,
  due_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_older_payouts_due();
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_record_payout(
  p_school_id uuid,
  p_business text,
  p_paystack_id text,
  p_settled_on date,
  p_amount_kes numeric,
  p_payment_refs text[]
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_record_payout(p_school_id, p_business, p_paystack_id, p_settled_on, p_amount_kes, p_payment_refs);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_reverse_entry(p_entry_id uuid, p_memo text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_reverse_entry(p_entry_id, p_memo);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_close_period(p_month date, p_reason text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_close_period(p_month, p_reason);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_reopen_period(p_month date, p_reason text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_reopen_period(p_month, p_reason);
$$;

revoke all on function private.admin_post_adjustment(uuid, date, text, jsonb) from public;
revoke all on function private.admin_record_payout(uuid, text, text, date, numeric, text[]) from public;
revoke all on function private.admin_older_payouts_due() from public;
revoke all on function public.admin_older_payouts_due() from public;
revoke all on function public.admin_record_payout(uuid, text, text, date, numeric, text[]) from public;
revoke all on function private.admin_reverse_entry(uuid, text) from public;
revoke all on function private.admin_close_period(date, text) from public;
revoke all on function private.admin_reopen_period(date, text) from public;
revoke all on function private.admin_refund_reference(uuid) from public;
revoke all on function public.admin_refund_reference(uuid) from public;
revoke all on function public.admin_post_adjustment(uuid, date, text, jsonb) from public;
revoke all on function public.admin_reverse_entry(uuid, text) from public;
revoke all on function public.admin_close_period(date, text) from public;
revoke all on function public.admin_reopen_period(date, text) from public;
revoke all on function public.ledger_trial_balance(uuid, date) from public;
revoke all on function public.ledger_monthly(uuid, date, date) from public;
grant execute on function private.admin_post_adjustment(uuid, date, text, jsonb) to service_role;
grant execute on function private.admin_reverse_entry(uuid, text) to service_role;
grant execute on function private.admin_close_period(date, text) to service_role;
grant execute on function private.admin_reopen_period(date, text) to service_role;
grant execute on function private.admin_refund_reference(uuid) to service_role;
grant execute on function public.admin_refund_reference(uuid) to service_role;
grant execute on function public.admin_post_adjustment(uuid, date, text, jsonb) to service_role;
grant execute on function public.admin_reverse_entry(uuid, text) to service_role;
grant execute on function public.admin_close_period(date, text) to service_role;
grant execute on function public.admin_reopen_period(date, text) to service_role;
grant execute on function public.ledger_trial_balance(uuid, date) to service_role;
grant execute on function public.ledger_monthly(uuid, date, date) to service_role;

comment on function private.admin_post_adjustment(uuid, date, text, jsonb) is
  'DriveRush su: a balanced adjusting entry with a reason, never in a closed month.';
comment on function public.admin_post_adjustment(uuid, date, text, jsonb) is
  'DriveRush su: a balanced adjusting entry with a reason, never in a closed month.';
comment on function private.admin_reverse_entry(uuid, text) is
  'DriveRush su: reverses an entry today (each entry once).';
comment on function public.admin_reverse_entry(uuid, text) is
  'DriveRush su: reverses an entry today (each entry once).';
comment on function private.admin_close_period(date, text) is
  'DriveRush su: closes a past month to new entries.';
comment on function public.admin_close_period(date, text) is
  'DriveRush su: closes a past month to new entries.';
comment on function private.admin_reopen_period(date, text) is
  'DriveRush su: reopens a closed month, with a reason.';
comment on function public.admin_reopen_period(date, text) is
  'DriveRush su: reopens a closed month, with a reason.';
comment on function public.ledger_trial_balance(uuid, date) is
  'A book''s trial balance on a date (row level security picks the book).';
comment on function public.ledger_monthly(uuid, date, date) is
  'A book''s debits and credits per account per month (row level security picks the book).';

comment on function private.admin_refund_reference(uuid) is
  'Paystack''s reference for refunding a settled payment of DriveRush''s own pass: su only (read live), never a school''s pass.';
comment on function public.admin_refund_reference(uuid) is
  'Paystack''s reference for refunding a settled payment of DriveRush''s own pass: su only (read live), never a school''s pass.';

comment on function private.admin_record_payout(uuid, text, text, date, numeric, text[]) is
  'su records a payout an older Paystack business made (the jobs cannot import it), posted as an imported payout is.';
comment on function public.admin_record_payout(uuid, text, text, date, numeric, text[]) is
  'su records a payout an older Paystack business made (wrapper of private.admin_record_payout).';
comment on function private.admin_older_payouts_due() is
  'Every share of an older Paystack business''s payment that no recorded payout has paid yet (staff).';
comment on function public.admin_older_payouts_due() is
  'What an older Paystack business still has to have recorded (wrapper of private.admin_older_payouts_due).';
