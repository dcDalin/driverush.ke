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
