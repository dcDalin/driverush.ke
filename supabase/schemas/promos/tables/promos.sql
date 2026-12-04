-- ===================================================
-- TABLE: public.promos
-- ===================================================
-- A promotion DriveRush staff run (owner, 2026-12-03): an exclusive car
-- livery (`livery`: the learner's saloon wrap and roof board, worn by
-- learners with no running school pass; at most 5 live at once) or an ad
-- (`ad`: pictures in the places promo_placements switches on). Every
-- picture is a promo-media path (`_private` checks in
-- promos/functions/promo_media_checks.sql), or, for a school's livery
-- promotion with use_school_livery, the school's own live livery.
--
-- Shown now = active, not archived, its advertiser not archived, and now
-- inside [starts_at, ends_at). active_promos() hands those to the app,
-- without the deal (paid_until, amount_kes) or anyone's contacts.
create table public.promos (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references public.advertisers (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  title text not null check (char_length(btrim(title)) between 2 and 80),
  kind public.promo_kind not null,
  -- Brand colours: paint for big areas, ink for text on white.
  paint text not null default '#1f2937' check (private.valid_hex_colour(paint)),
  ink text not null default '#111827' check (private.valid_hex_colour(ink)),
  media jsonb not null default '{}'::jsonb check (private.valid_promo_media(media, id)),
  -- A school's livery promotion may wear the school's live livery (its
  -- saloon wrap and roof board) instead of uploading them again.
  use_school_livery boolean not null default false,
  active boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  -- How often it comes up against the others (1 to 10).
  weight smallint not null default 5 check (weight between 1 and 10),
  -- The deal, a record only (no payment flow): paid up to, and how much.
  paid_until date,
  amount_kes integer check (amount_kes is null or amount_kes between 0 and 100000000),
  archived_at timestamptz,
  -- The first time it was switched on: from then on it is archived, never deleted.
  first_active_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (not use_school_livery or kind = 'livery'),
  check (not (active and archived_at is not null))
);

create index promos_advertiser_idx on public.promos (advertiser_id);
create index promos_live_idx on public.promos (kind, starts_at) where active and archived_at is null;
create index promos_created_by_idx on public.promos (created_by);

comment on table public.promos is
  'An exclusive livery or an ad DriveRush runs: media as promo-media paths, dates, weight and the deal. Staff only; learners read active_promos().';
comment on column public.promos.amount_kes is
  'What the deal is worth, for the record. No payment flows through it.';
