-- ===================================================
-- ENUMS: the ledger (owner, 2026-11-28: proper accounting)
-- ===================================================
create type public.ledger_account_type as enum ('asset', 'liability', 'equity', 'revenue', 'expense');

comment on type public.ledger_account_type is
  'An account''s class: assets and expenses grow by debits; liabilities, equity and revenue by credits (a contra account says so with its normal side).';

create type public.ledger_side as enum ('debit', 'credit');

comment on type public.ledger_side is
  'The side an account normally grows on.';

create type public.journal_kind as enum (
  'sale', 'recognition', 'payout', 'refund', 'chargeback', 'adjustment', 'reversal'
);

comment on type public.journal_kind is
  'What a journal entry records: a pass sold, revenue earned over a pass''s days, a Paystack payout, a refund, a chargeback, a manual adjusting entry, or the reversal of an earlier entry.';
