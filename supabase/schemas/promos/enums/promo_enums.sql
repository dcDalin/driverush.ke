-- ===================================================
-- ENUMS: promotions (exclusive liveries and paid ad slots)
-- ===================================================
-- Owner, 2026-12-03: DriveRush staff run up to 5 exclusive car liveries for
-- learners with no running school pass, and ad slots companies pay for.
-- Values change only together with the functions that write them.

-- Who pays: a driving school (it may lend its own live livery) or any other
-- company.
create type public.advertiser_kind as enum ('school', 'company');

-- An exclusive car livery (the learner's car and its roof board), or an ad
-- shown in the places of promo_slot.
create type public.promo_kind as enum ('livery', 'ad');

-- Where an ad shows. Each slot draws one picture of the promo's media:
--   billboard          media.billboard (1536 x 512)
--   shop_board         media.shop_board
--   roof_board         media.top_board (the board on a car's roof)
--   board_room_banner  media.banner (the classroom's banner)
--   lesson_card        media.logo (a card in a lesson, with the title)
create type public.promo_slot as enum (
  'billboard',
  'shop_board',
  'roof_board',
  'board_room_banner',
  'lesson_card'
);

-- What the promotions audit records (promo_audit_events).
create type public.promo_audit_action as enum (
  'advertiser_created',
  'advertiser_edited',
  'advertiser_archived',
  'advertiser_restored',
  'promo_created',
  'promo_edited',
  'promo_media_changed',
  'promo_activated',
  'promo_deactivated',
  'promo_archived',
  'promo_restored',
  'promo_deleted',
  'placement_on',
  'placement_off'
);
