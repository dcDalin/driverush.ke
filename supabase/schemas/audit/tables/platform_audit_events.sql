-- ===================================================
-- TABLE: public.platform_audit_events
-- ===================================================
-- DriveRush's own audit trail (owner, 2026-12-06): changes that belong to no
-- school, such as a plan's price, the school pass's terms, a price offer, free
-- time given to a learner, and a payment that settled while a pass was still
-- running. One row per thing done, by whom, with ids and from/to values in
-- detail. Append-only: written by private.platform_audit in the function that
-- made the change (same transaction), never by a client, never changed or
-- removed (private.platform_audit_append_only). The su reads it on the
-- console's Pricing page.
create table public.platform_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z]+(_[a-z]+)*$' and char_length(action) <= 40),
  subject_user_id uuid references auth.users (id) on delete set null,
  detail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 2048),
  occurred_at timestamptz not null default clock_timestamp()
);

create index platform_audit_events_at_idx on public.platform_audit_events (occurred_at desc);
create index platform_audit_events_actor_idx on public.platform_audit_events (actor_id);
create index platform_audit_events_subject_idx
  on public.platform_audit_events (subject_user_id) where subject_user_id is not null;

comment on table public.platform_audit_events is
  'DriveRush''s own audit trail (prices, offers, free time): append-only, written by private.platform_audit, read by the su.';
