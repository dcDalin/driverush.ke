-- ===================================================
-- TRIGGERS: the ledger keeps its rules, and money events post themselves
-- ===================================================

-- An entry balances: at commit, its lines' debits equal its credits, and it
-- has at least two (a deferred constraint trigger, so post_entry can write
-- the entry, then its lines).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: constraint triggers on journal_entries, journal_lines
create or replace function private.ledger_check_balanced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- A line names its entry; an entry is its own.
  v_entry uuid := coalesce((to_jsonb(new) ->> 'entry_id')::uuid, (to_jsonb(new) ->> 'id')::uuid);
  v_debit numeric;
  v_credit numeric;
  v_lines integer;
begin
  -- Gone again in the same transaction (a whole book removed with its school).
  if not exists (select 1 from public.journal_entries where id = v_entry) then
    return null;
  end if;
  select coalesce(sum(debit_kes), 0), coalesce(sum(credit_kes), 0), count(*)
    into v_debit, v_credit, v_lines
    from public.journal_lines where entry_id = v_entry;
  if v_lines < 2 or v_debit <> v_credit then
    raise exception 'ledger_unbalanced' using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create constraint trigger journal_entries_balanced
  after insert on public.journal_entries
  deferrable initially deferred
  for each row execute function private.ledger_check_balanced();

create constraint trigger journal_lines_balanced
  after insert on public.journal_lines
  deferrable initially deferred
  for each row execute function private.ledger_check_balanced();

-- Entries and lines are never changed. They are removed only with their
-- whole book, when the school itself is removed (the test suites' clean-up;
-- the app archives schools and never deletes one).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: triggers on journal_entries, journal_lines, ledger_books
create or replace function private.ledger_immutable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and old.school_id is not null
     and not exists (select 1 from public.schools where id = old.school_id) then
    return old;
  end if;
  raise exception 'ledger_immutable' using errcode = 'P0001';
end;
$$;

create or replace trigger journal_entries_immutable
  before update or delete on public.journal_entries
  for each row execute function private.ledger_immutable();

create or replace trigger journal_lines_immutable
  before update or delete on public.journal_lines
  for each row execute function private.ledger_immutable();

create or replace trigger ledger_books_immutable
  before update or delete on public.ledger_books
  for each row execute function private.ledger_immutable();

-- A payment settles or is refunded: its entries post in the same
-- transaction (settle_payment, refund_payment, the seed alike).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on payments
create or replace function private.ledger_on_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'succeeded'
     and (tg_op = 'INSERT' or old.status is distinct from 'succeeded') then
    perform private.ledger_post_sale(new.id);
  elsif new.status = 'refunded' and tg_op = 'UPDATE' and old.status = 'succeeded' then
    perform private.ledger_post_refund(new.id);
  end if;
  return null;
end;
$$;

create or replace trigger payments_post_to_ledger
  after insert or update of status on public.payments
  for each row execute function private.ledger_on_payment();

-- A pass bought with a payment starts: its DriveRush share starts earning.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_subscriptions
create or replace function private.ledger_on_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payment_id is not null then
    perform private.ledger_open_schedule(new.id);
  end if;
  return null;
end;
$$;

create or replace trigger learner_subscriptions_open_schedule
  after insert on public.learner_subscriptions
  for each row execute function private.ledger_on_subscription();

create or replace trigger revenue_schedules_set_updated_at
  before update on public.revenue_schedules
  for each row execute function private.set_updated_at();

create or replace trigger ledger_periods_set_updated_at
  before update on public.ledger_periods
  for each row execute function private.set_updated_at();

revoke all on function private.ledger_check_balanced() from public;
revoke all on function private.ledger_immutable() from public;
revoke all on function private.ledger_on_payment() from public;
revoke all on function private.ledger_on_subscription() from public;
grant execute on function private.ledger_check_balanced() to service_role;
grant execute on function private.ledger_immutable() to service_role;
grant execute on function private.ledger_on_payment() to service_role;
grant execute on function private.ledger_on_subscription() to service_role;

comment on function private.ledger_check_balanced() is
  'Trigger (deferred): a journal entry has two or more lines and its debits equal its credits.';
comment on function private.ledger_immutable() is
  'Trigger: journal entries, lines and books are never changed; removed only with their school.';
comment on function private.ledger_on_payment() is
  'Trigger: posts a payment''s sale when it settles and its refund or chargeback when refunded.';
comment on function private.ledger_on_subscription() is
  'Trigger: a pass bought with a payment starts earning its DriveRush share.';
