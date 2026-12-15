-- ===================================================
-- TABLES: the ledger (owner, 2026-11-28)
-- ===================================================
-- Double-entry books, on accrual: DriveRush's own book, and one book per
-- school that is the school's statement of account with DriveRush and
-- Paystack (not the school's own books). docs/schools/payments.md, "The books",
-- has the chart and the journal for every event.
--
-- Rules the database keeps (ledger/triggers):
--   - every entry balances: its debits equal its credits;
--   - entries and lines are never changed or removed: a correction is a
--     reversing entry (only a school's whole book goes with the school);
--   - the same event never posts twice (idempotency_key);
--   - nothing is dated inside a closed month (ledger_periods).
-- Clients never write here: private.post_entry is the one way in.

-- One per owner of accounts: DriveRush (school_id null) and each school.
create table public.ledger_books (
  id uuid primary key default gen_random_uuid(),
  school_id uuid unique references public.schools (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  created_at timestamptz not null default now()
);

-- At most one DriveRush book.
create unique index ledger_books_platform_idx
  on public.ledger_books ((school_id is null)) where school_id is null;

comment on table public.ledger_books is
  'Ledger books: DriveRush''s own (school_id null) and one statement book per school.';

-- The chart of accounts, per book.
create table public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.ledger_books (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  name text not null check (char_length(name) between 2 and 80),
  type public.ledger_account_type not null,
  normal_side public.ledger_side not null,
  -- Shown in reports; an account off (VAT payable until DriveRush
  -- registers) takes no postings.
  is_active boolean not null default true,
  unique (book_id, code)
);

comment on table public.ledger_accounts is
  'The chart of accounts of each book: code, name, class and normal side.';

-- A journal entry: one event, two or more lines that balance.
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.ledger_books (id) on delete cascade,
  -- The book's school (null for DriveRush's), for row level security.
  school_id uuid references public.schools (id) on delete cascade,
  entry_date date not null,
  kind public.journal_kind not null,
  memo text not null check (char_length(memo) between 2 and 300),
  source_type text not null check (source_type in ('payment', 'settlement', 'schedule', 'manual', 'entry')),
  source_id uuid,
  idempotency_key text not null unique check (char_length(idempotency_key) between 3 and 200),
  reverses_entry_id uuid references public.journal_entries (id) on delete cascade,
  posted_by uuid references auth.users (id) on delete set null,
  posted_at timestamptz not null default now()
);

create index journal_entries_book_date_idx on public.journal_entries (book_id, entry_date);
create index journal_entries_school_idx on public.journal_entries (school_id);
create index journal_entries_reverses_idx on public.journal_entries (reverses_entry_id);
create index journal_entries_posted_by_idx on public.journal_entries (posted_by);
create index journal_entries_source_idx on public.journal_entries (source_type, source_id);

comment on table public.journal_entries is
  'Journal entries: one event each (sale, recognition, payout, refund, chargeback, adjustment, reversal). Never changed; corrected by reversal.';

-- The lines of an entry: a debit or a credit to one account. The payment,
-- branch and learner they are about are kept as plain ids, history that
-- outlives the rows.
create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  book_id uuid not null references public.ledger_books (id) on delete cascade,
  school_id uuid references public.schools (id) on delete cascade,
  account_id uuid not null references public.ledger_accounts (id) on delete cascade,
  debit_kes numeric(14, 2) not null default 0 check (debit_kes >= 0),
  credit_kes numeric(14, 2) not null default 0 check (credit_kes >= 0),
  payment_id uuid,
  branch_id uuid,
  learner_user_id uuid,
  memo text check (memo is null or char_length(memo) between 1 and 300),
  check ((debit_kes > 0) <> (credit_kes > 0))
);

create index journal_lines_entry_idx on public.journal_lines (entry_id);
create index journal_lines_book_account_idx on public.journal_lines (book_id, account_id);
create index journal_lines_account_idx on public.journal_lines (account_id);
create index journal_lines_school_idx on public.journal_lines (school_id);
create index journal_lines_payment_idx on public.journal_lines (payment_id);

comment on table public.journal_lines is
  'Journal lines: a debit or a credit (KES, 2 decimals) to one account of the entry''s book.';

-- Months of every book. A closed month takes no entry dated inside it.
create table public.ledger_periods (
  month date primary key check (extract(day from month) = 1),
  closed_at timestamptz,
  closed_by uuid references auth.users (id) on delete set null,
  close_reason text check (close_reason is null or char_length(close_reason) between 2 and 300),
  reopened_at timestamptz,
  reopened_by uuid references auth.users (id) on delete set null,
  reopen_reason text check (reopen_reason is null or char_length(reopen_reason) between 2 and 300),
  updated_at timestamptz not null default now()
);

create index ledger_periods_closed_by_idx on public.ledger_periods (closed_by);
create index ledger_periods_reopened_by_idx on public.ledger_periods (reopened_by);

comment on table public.ledger_periods is
  'Accounting months: closed by DriveRush su (no entry dated inside), reopened with a reason.';

-- What DriveRush earns from a pass, earned day by day over the pass's own
-- days (accrual, IFRS 15): the unearned rest is a liability.
create table public.revenue_schedules (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id) on delete cascade,
  revenue_code text not null check (revenue_code in ('4010', '4020')),
  amount_kes numeric(14, 2) not null check (amount_kes > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  recognised_kes numeric(14, 2) not null default 0,
  status text not null default 'running' check (status in ('running', 'done', 'stopped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (recognised_kes >= 0 and recognised_kes <= amount_kes)
);

create index revenue_schedules_running_idx on public.revenue_schedules (status, ends_at);

comment on table public.revenue_schedules is
  'Each pass''s DriveRush share, earned straight-line over the pass''s days; the nightly job moves it from unearned to revenue.';

-- Paystack's payouts to a bank, imported each night: DriveRush's own
-- (school_id null) and each school's subaccount.
create table public.paystack_settlements (
  id uuid primary key default gen_random_uuid(),
  paystack_id text not null check (char_length(paystack_id) between 1 and 60),
  school_id uuid references public.schools (id) on delete cascade,
  subaccount_code text,
  amount_kes numeric(14, 2) not null check (amount_kes >= 0),
  fees_kes numeric(14, 2) not null default 0 check (fees_kes >= 0),
  settled_on date not null,
  status text not null check (char_length(status) between 2 and 30),
  -- What the sales it pays out say it should be, when Paystack lists them.
  expected_kes numeric(14, 2),
  payment_refs text[] not null default '{}',
  entry_id uuid references public.journal_entries (id) on delete set null,
  raw jsonb,
  imported_at timestamptz not null default now(),
  unique nulls not distinct (paystack_id, school_id)
);

create index paystack_settlements_school_idx on public.paystack_settlements (school_id);
create index paystack_settlements_entry_idx on public.paystack_settlements (entry_id);
-- "Is this sale paid out?" asked of every sale in flight, every hour
-- (owner, 2026-12-16: built for a thousand schools).
create index paystack_settlements_refs_idx on public.paystack_settlements using gin (payment_refs);

comment on table public.paystack_settlements is
  'Paystack payouts to DriveRush''s and each school''s bank, imported nightly and posted as payouts.';

-- Is DriveRush in step with Paystack? (owner, 2026-12-15: the schools'
-- payouts went unimported for days and nothing said so.) Paystack is the
-- source of truth for money: every payment, fee and payout here is copied
-- from it. Once a day (and on "Check now") the payments function reads
-- Paystack's payments of the last week and its balance, and
-- private.record_paystack_check compares them with this copy: payments
-- both ways, every sale paid out within three working days, payouts
-- against their sales, the jobs' own problems. One row per check; staff
-- hear of one that found something.
create table public.paystack_checks (
  id uuid primary key default gen_random_uuid(),
  checked_at timestamptz not null default now(),
  -- The payments compared: created in [window_from, window_to).
  window_from timestamptz not null,
  window_to timestamptz not null check (window_to > window_from),
  -- How many of Paystack's payments were read (null: Paystack did not answer).
  paystack_payments integer check (paystack_payments is null or paystack_payments >= 0),
  -- Paystack's balance for DriveRush's business as it answered (GET
  -- /balance, KES), beside "At Paystack" in DriveRush's books. Shown, not
  -- judged: Paystack does not document what its balance holds.
  paystack_balance_kes numeric(14, 2),
  books_at_paystack_kes numeric(14, 2),
  -- What does not match, one object each: kind, reference or payout, the
  -- school, the amounts and the two sides' word for it.
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array'),
  ok boolean generated always as (jsonb_array_length(issues) = 0) stored,
  notified boolean not null default false
);

create index paystack_checks_checked_idx on public.paystack_checks (checked_at desc);

comment on table public.paystack_checks is
  'Each check of DriveRush''s payments, payouts and balance against Paystack''s own, and what did not match.';

-- One check against Paystack while it runs (owner, 2026-12-16): hourly, the
-- work split into jobs on the pgmq queue `paystack_jobs` (one for
-- DriveRush's payouts and balance, one per school with money in flight,
-- one per six hours of Paystack's payments), so a thousand schools are
-- read in small Edge Function calls. Each job's findings gather here; the
-- last one done closes the run into a paystack_checks row
-- (ledger/functions/paystack_runs.sql).
create table public.paystack_runs (
  id uuid primary key default gen_random_uuid(),
  -- hourly (cron), daily (the first hourly after 05:00 Nairobi: a week of
  -- payments, not a day) or manual ("Check now").
  kind text not null check (kind in ('hourly', 'daily', 'manual')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- The payments compared: created in [window_from, window_to).
  window_from timestamptz not null,
  window_to timestamptz not null check (window_to > window_from),
  units_total integer not null check (units_total > 0),
  units_left integer not null check (units_left between 0 and units_total),
  schools integer not null default 0 check (schools >= 0),
  -- What the jobs found: problems, Paystack's payments that do not match.
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array'),
  paystack_payments integer not null default 0 check (paystack_payments >= 0),
  -- A slice of Paystack's payments could not be read.
  payments_unread boolean not null default false,
  paystack_balance_kes numeric(14, 2),
  check_id uuid references public.paystack_checks (id) on delete set null
);

create index paystack_runs_open_idx on public.paystack_runs (started_at) where finished_at is null;
create index paystack_runs_started_idx on public.paystack_runs (started_at desc);
create index paystack_runs_check_idx on public.paystack_runs (check_id);

comment on table public.paystack_runs is
  'A check against Paystack while its queued jobs run; closed into paystack_checks by the last.';
