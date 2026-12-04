-- ===================================================
-- TABLE: public.promo_placements
-- ===================================================
-- Where an ad shows (promo_slot), each switched on or off by staff. A slot
-- shows only while the promotion has the picture it draws
-- (private.promo_slot_media).
create table public.promo_placements (
  promo_id uuid not null references public.promos (id) on delete cascade,
  slot public.promo_slot not null,
  active boolean not null default true,
  primary key (promo_id, slot)
);

comment on table public.promo_placements is
  'The places an ad shows (billboard, shop board, roof board, classroom banner, lesson card). Staff only.';
