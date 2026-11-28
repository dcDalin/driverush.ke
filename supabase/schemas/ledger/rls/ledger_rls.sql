-- ===================================================
-- ACCESS: the ledger tables
-- ===================================================
-- Reads:  DriveRush staff read every book; a school's owner reads their
--         school's book (its accounts, entries, lines and payouts), never
--         DriveRush's; branch admins and learners read none of it.
-- Writes: No client: private.post_entry (through the money events and the
--         su functions) and the nightly job (service role).
-- Grants: anon: none; authenticated: SELECT

alter table public.ledger_books enable row level security;
create policy "ledger_books: staff or the school's owner read"
  on public.ledger_books for select to authenticated
  using ((select private.is_staff()) or (school_id is not null and private.is_school_owner(school_id)));

alter table public.ledger_accounts enable row level security;
create policy "ledger_accounts: staff or the book's school owner read"
  on public.ledger_accounts for select to authenticated
  using (
    (select private.is_staff())
    or private.owns_ledger_book(book_id)
  );

alter table public.journal_entries enable row level security;
create policy "journal_entries: staff or the school's owner read"
  on public.journal_entries for select to authenticated
  using ((select private.is_staff()) or (school_id is not null and private.is_school_owner(school_id)));

alter table public.journal_lines enable row level security;
create policy "journal_lines: staff or the school's owner read"
  on public.journal_lines for select to authenticated
  using ((select private.is_staff()) or (school_id is not null and private.is_school_owner(school_id)));

alter table public.ledger_periods enable row level security;
create policy "ledger_periods: staff read"
  on public.ledger_periods for select to authenticated
  using ((select private.is_staff()));

alter table public.revenue_schedules enable row level security;
create policy "revenue_schedules: staff read"
  on public.revenue_schedules for select to authenticated
  using ((select private.is_staff()));

alter table public.paystack_settlements enable row level security;
create policy "paystack_settlements: staff or the school's owner read"
  on public.paystack_settlements for select to authenticated
  using ((select private.is_staff()) or (school_id is not null and private.is_school_owner(school_id)));
