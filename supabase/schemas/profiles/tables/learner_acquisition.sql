-- ===================================================
-- TABLE: public.learner_acquisition
-- ===================================================
-- How a learner first came (owner, 2026-12-06: the launch runs on Meta and
-- TikTok ads): the first tagged visit on that phone (utm_* and an ad's click
-- id), kept in a 30-day cookie (`dr_src`) until the account is made, then
-- saved once by private.record_acquisition when they finish /welcome. First
-- touch wins: a row is never changed. Staff read it for the growth page's
-- channels (private.admin_conversion).
create table public.learner_acquisition (
  user_id uuid primary key references auth.users (id) on delete cascade,
  utm_source text check (utm_source is null or char_length(utm_source) between 1 and 80),
  utm_medium text check (utm_medium is null or char_length(utm_medium) between 1 and 80),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) between 1 and 120),
  utm_content text check (utm_content is null or char_length(utm_content) between 1 and 120),
  -- Which ad network's click id was on the landing address (never the id).
  click_id text check (click_id is null or click_id in ('fbclid', 'ttclid', 'gclid')),
  landing_path text check (landing_path is null or (landing_path ~ '^/' and char_length(landing_path) <= 200)),
  first_seen_at timestamptz,
  recorded_at timestamptz not null default now()
);

create index learner_acquisition_campaign_idx
  on public.learner_acquisition (utm_source, utm_campaign);

comment on table public.learner_acquisition is
  'How a learner first came (utm and ad click), saved once at /welcome; staff read it for the growth page.';
