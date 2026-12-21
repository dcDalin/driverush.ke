-- ===================================================
-- outbound_emails: every email DriveRush sends itself (owner, 2026-12-09)
-- ===================================================
-- Queued by the SQL that makes the change, in its own transaction
-- (private.queue_email): an invite, a hand-over, a deal, a bank decision,
-- a bank change (to every owner), a welcome, a free pass. The Edge Function `notification-emails` renders each from its
-- kind and params (`supabase/functions/_shared/emails/outbound.ts`) and
-- sends it; this row is the trail. No client reads or writes it.
-- ===================================================

create table public.outbound_emails (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'student_invite', 'student_released', 'invite_withdrawn',
    'admin_invite', 'admin_removed', 'owner_invite',
    'bank_decision', 'bank_change', 'deal_notice',
    'welcome_learner', 'welcome_owner', 'welcome_admin',
    'free_pass_invite'
  )),
  to_email extensions.citext not null,
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  -- One email per key, ever (a welcome); null for the ones sent again.
  dedupe_key text unique,
  school_id uuid references public.schools (id) on delete set null,
  -- unsubscribed: the address asked for no more email (email_unsubscribes),
  -- so it was never sent (owner, 2026-12-21).
  state text not null default 'queued' check (state in ('queued', 'sent', 'failed', 'unsubscribed')),
  -- The clock, not the transaction's start: one change's emails keep their order.
  created_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz
);

create index outbound_emails_school_id_idx on public.outbound_emails (school_id);
create index outbound_emails_created_at_idx on public.outbound_emails (created_at);
create index outbound_emails_to_email_idx on public.outbound_emails (to_email);

comment on table public.outbound_emails is
  'Every email DriveRush sends itself, queued by the change that causes it and sent by the notification-emails Edge Function (owner, 2026-12-09).';
