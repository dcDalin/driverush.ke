-- ===================================================
-- TABLE: public.promo_audit_events
-- ===================================================
-- Every change to an advertiser, a promotion or its placements: who, what,
-- and the columns that changed (from and to). Append-only, written by
-- triggers (private.audit_promo_change and friends) in the same
-- transaction, never by a client. No foreign keys on purpose: a deleted
-- promotion keeps its history.
create table public.promo_audit_events (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid,
  advertiser_id uuid,
  actor_id uuid references auth.users (id) on delete set null,
  action public.promo_audit_action not null,
  from_values jsonb not null default '{}'::jsonb check (jsonb_typeof(from_values) = 'object'),
  to_values jsonb not null default '{}'::jsonb check (jsonb_typeof(to_values) = 'object'),
  occurred_at timestamptz not null default clock_timestamp()
);

create index promo_audit_events_promo_idx
  on public.promo_audit_events (promo_id, occurred_at desc) where promo_id is not null;
create index promo_audit_events_advertiser_idx
  on public.promo_audit_events (advertiser_id, occurred_at desc) where advertiser_id is not null;
create index promo_audit_events_actor_idx on public.promo_audit_events (actor_id);
create index promo_audit_events_time_idx on public.promo_audit_events (occurred_at desc);

comment on table public.promo_audit_events is
  'The promotions audit: who changed an advertiser, a promotion or a placement, with from/to values. Append-only; staff read.';
