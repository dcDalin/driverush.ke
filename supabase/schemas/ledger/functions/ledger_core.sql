-- ===================================================
-- FUNCTIONS: the ledger's core (books, charts, posting)
-- ===================================================

-- Accounts every book of a kind starts with. DriveRush's book is its own
-- accounts; a school's book is its statement with DriveRush and Paystack.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ledger_platform_book, private.ledger_school_book
create or replace function private.ledger_seed_chart(p_book_id uuid, p_school boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ledger_accounts (book_id, code, name, type, normal_side, is_active)
  select p_book_id, a.code, a.name, a.type::public.ledger_account_type,
         a.side::public.ledger_side, a.active
    from (values
      -- DriveRush
      (false, '1010', 'Bank', 'asset', 'debit', true),
      (false, '1020', 'Paystack balance', 'asset', 'debit', true),
      (false, '2010', 'Unearned pass revenue', 'liability', 'credit', true),
      (false, '2030', 'VAT payable', 'liability', 'credit', false),
      (false, '3010', 'Retained earnings', 'equity', 'credit', true),
      (false, '4010', 'Pass revenue', 'revenue', 'credit', true),
      (false, '4020', 'Platform fees', 'revenue', 'credit', true),
      (false, '4030', 'Self-enrolment fees', 'revenue', 'credit', true),
      (false, '4090', 'Refunds', 'revenue', 'debit', true),
      (false, '5010', 'Payment processing fees', 'expense', 'debit', true),
      (false, '5020', 'Chargebacks and disputes', 'expense', 'debit', true),
      -- A school
      (true, '1010', 'Paid to your bank', 'asset', 'debit', true),
      (true, '1020', 'Due from Paystack', 'asset', 'debit', true),
      (true, '4010', 'Pass sales', 'revenue', 'credit', true),
      (true, '4020', 'Paystack fee covered by DriveRush', 'revenue', 'credit', true),
      (true, '4090', 'Refunds and chargebacks', 'revenue', 'debit', true),
      (true, '5010', 'DriveRush fee', 'expense', 'debit', true),
      (true, '5020', 'Paystack fees', 'expense', 'debit', true)
    ) as a(school, code, name, type, side, active)
   where a.school = p_school
  on conflict (book_id, code) do nothing;
$$;

-- DriveRush's own book, made with its chart the first time it is needed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings, ledger reports
create or replace function private.ledger_platform_book()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.ledger_books where school_id is null;
  if v_id is null then
    insert into public.ledger_books (school_id, name) values (null, 'DriveRush')
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.ledger_books where school_id is null;
    end if;
    perform private.ledger_seed_chart(v_id, false);
  end if;
  return v_id;
end;
$$;

-- A school's book, made with its chart the first time it is needed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings
create or replace function private.ledger_school_book(p_school_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.ledger_books where school_id = p_school_id;
  if v_id is null then
    insert into public.ledger_books (school_id, name)
    select s.id, s.name from public.schools as s where s.id = p_school_id
    on conflict (school_id) do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.ledger_books where school_id = p_school_id;
    end if;
    if v_id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    perform private.ledger_seed_chart(v_id, true);
  end if;
  return v_id;
end;
$$;

-- Whether the caller owns the school a book belongs to (row level security
-- on ledger_accounts, which has no school column of its own).
--
-- Access:  authenticated (evaluated as the caller inside policies)
-- Guard:   public (answers for the caller)
-- Callers: RLS policy on ledger_accounts
create or replace function private.owns_ledger_book(p_book_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ledger_books as b
     where b.id = p_book_id and b.school_id is not null
       and private.is_school_owner(b.school_id)
  );
$$;

-- The Nairobi date of a moment (books are kept in Kenyan days).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings
create or replace function private.nairobi_date(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_at at time zone 'Africa/Nairobi')::date;
$$;

-- Whether the month a date falls in is open for entries.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.post_entry, private.ledger_entry_date
create or replace function private.ledger_period_open(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.ledger_periods as p
     where p.month = date_trunc('month', p_date)::date and p.closed_at is not null
  );
$$;

-- The date an event is booked on: its own, or today's when its month is
-- already closed (a late webhook after month end goes in the open month).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings
create or replace function private.ledger_entry_date(p_at timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.ledger_period_open(private.nairobi_date(p_at))
              then private.nairobi_date(p_at)
              else private.nairobi_date(now()) end;
$$;

-- The one way into the ledger: an entry and its lines, in one go.
-- p_lines is [{ "code", "debit" | "credit", "payment_id", "branch_id",
-- "learner_user_id", "memo" }]; zero lines are left out. The same
-- p_key posts once: a second call returns the first entry. Balance is
-- checked here and again by a deferred trigger at commit.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings, admin_post_adjustment, admin_reverse_entry
create or replace function private.post_entry(
  p_book_id uuid,
  p_entry_date date,
  p_kind public.journal_kind,
  p_memo text,
  p_source_type text,
  p_source_id uuid,
  p_key text,
  p_lines jsonb,
  p_actor uuid default null,
  p_reverses uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry uuid;
  v_school uuid;
  v_line jsonb;
  v_account uuid;
  v_debit numeric(14, 2);
  v_credit numeric(14, 2);
  v_total_debit numeric(14, 2) := 0;
  v_total_credit numeric(14, 2) := 0;
  v_count integer := 0;
begin
  select id into v_entry from public.journal_entries where idempotency_key = p_key;
  if v_entry is not null then
    return v_entry;
  end if;
  if not private.ledger_period_open(p_entry_date) then
    raise exception 'period_closed' using errcode = 'P0001';
  end if;
  select school_id into v_school from public.ledger_books where id = p_book_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_debit := round(coalesce((v_line ->> 'debit')::numeric, 0), 2);
    v_credit := round(coalesce((v_line ->> 'credit')::numeric, 0), 2);
    if v_debit < 0 or v_credit < 0 or (v_debit > 0 and v_credit > 0) then
      raise exception 'bad_line' using errcode = 'P0001';
    end if;
    continue when v_debit = 0 and v_credit = 0;
    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then
    return null;
  end if;
  if v_count < 2 or v_total_debit <> v_total_credit then
    raise exception 'ledger_unbalanced' using errcode = 'P0001';
  end if;

  insert into public.journal_entries (
    book_id, school_id, entry_date, kind, memo, source_type, source_id,
    idempotency_key, reverses_entry_id, posted_by
  ) values (
    p_book_id, v_school, p_entry_date, p_kind, p_memo, p_source_type, p_source_id,
    p_key, p_reverses, p_actor
  )
  returning id into v_entry;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_debit := round(coalesce((v_line ->> 'debit')::numeric, 0), 2);
    v_credit := round(coalesce((v_line ->> 'credit')::numeric, 0), 2);
    continue when v_debit = 0 and v_credit = 0;
    select a.id into v_account from public.ledger_accounts as a
     where a.book_id = p_book_id and a.code = v_line ->> 'code' and a.is_active;
    if v_account is null then
      raise exception 'unknown_account' using errcode = 'P0001';
    end if;
    insert into public.journal_lines (
      entry_id, book_id, school_id, account_id, debit_kes, credit_kes,
      payment_id, branch_id, learner_user_id, memo
    ) values (
      v_entry, p_book_id, v_school, v_account, v_debit, v_credit,
      nullif(v_line ->> 'payment_id', '')::uuid, nullif(v_line ->> 'branch_id', '')::uuid,
      nullif(v_line ->> 'learner_user_id', '')::uuid, nullif(v_line ->> 'memo', '')
    );
  end loop;
  return v_entry;
end;
$$;

revoke all on function private.ledger_seed_chart(uuid, boolean) from public;
revoke all on function private.owns_ledger_book(uuid) from public;
revoke all on function private.ledger_platform_book() from public;
revoke all on function private.ledger_school_book(uuid) from public;
revoke all on function private.nairobi_date(timestamptz) from public;
revoke all on function private.ledger_period_open(date) from public;
revoke all on function private.ledger_entry_date(timestamptz) from public;
revoke all on function private.post_entry(uuid, date, public.journal_kind, text, text, uuid, text, jsonb, uuid, uuid) from public;
grant execute on function private.ledger_seed_chart(uuid, boolean) to service_role;
grant execute on function private.owns_ledger_book(uuid) to service_role;
grant execute on function private.ledger_platform_book() to service_role;
grant execute on function private.ledger_school_book(uuid) to service_role;
grant execute on function private.nairobi_date(timestamptz) to service_role;
grant execute on function private.ledger_period_open(date) to service_role;
grant execute on function private.ledger_entry_date(timestamptz) to service_role;
grant execute on function private.post_entry(uuid, date, public.journal_kind, text, text, uuid, text, jsonb, uuid, uuid) to service_role;

comment on function private.ledger_seed_chart(uuid, boolean) is
  'Gives a book its chart of accounts (DriveRush''s, or a school''s statement accounts).';
comment on function private.ledger_platform_book() is
  'DriveRush''s ledger book, made with its chart the first time.';
comment on function private.ledger_school_book(uuid) is
  'A school''s ledger book, made with its chart the first time.';
comment on function private.owns_ledger_book(uuid) is
  'Whether the caller owns the school of this ledger book.';
comment on function private.nairobi_date(timestamptz) is
  'The Africa/Nairobi date of a moment.';
comment on function private.ledger_period_open(date) is
  'Whether the accounting month of a date is open.';
comment on function private.ledger_entry_date(timestamptz) is
  'The date an event is booked on: its own Nairobi date, or today when its month is closed.';
comment on function private.post_entry(uuid, date, public.journal_kind, text, text, uuid, text, jsonb, uuid, uuid) is
  'Posts one balanced journal entry with its lines, once per key; the only way into the ledger.';
