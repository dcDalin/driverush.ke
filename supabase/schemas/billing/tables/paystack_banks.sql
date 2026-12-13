-- ===================================================
-- TABLE: public.paystack_banks
-- ===================================================
-- Paystack's Kenyan banks (owner, 2026-12-09: Supabase does the work, the site
-- presents): the bank forms' list, kept here so no page asks Paystack. The
-- Edge Function `payments` replaces it on the daily job
-- (private.replace_paystack_banks); the local seed holds the stand-in
-- Paystack's two.
create table public.paystack_banks (
  code text primary key check (char_length(code) between 1 and 20),
  name text not null check (char_length(name) between 1 and 200),
  updated_at timestamptz not null default now()
);

comment on table public.paystack_banks is
  'Paystack''s Kenyan banks for the bank forms, refreshed daily by the payments function.';
