-- ===================================================
-- GRANTS: who may read and write our tables
-- ===================================================
-- The only place that grants table privileges to anon or authenticated.
-- Row level security then decides which rows; a privilege missing here means
-- the API refuses the statement before any policy runs. The declared intent
-- per table is tests.table_access in
-- supabase/tests/database/000_security_manifest.test.sql.
--
-- Listed last in supabase/config.toml schema_paths and copied verbatim into a
-- migration whenever it changes.

-- ── 1. Nothing is readable or writable by clients by default ────────────
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

-- ── 2. Start from nothing ───────────────────────────────────────────────
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ── 3. anon: the plans (pricing page) ───────────────────────────────────
grant select on public.plans to anon;

-- A school's public face: everyone reads an active school's profile and its
-- live livery (row level security picks the rows). Who edited or made them
-- (updated_by, created_by) is not granted.
grant select (school_id, tagline, about, phone, whatsapp, email, website_url, socials,
              brand_paint, brand_ink, logo, logo_mono, updated_at)
  on public.school_profiles to anon, authenticated;
grant select (id, school_id, status, label, base_color, rail, paint, top_board, banner,
              posters, marks, thumbs, created_at, published_at)
  on public.school_liveries to anon, authenticated;

-- DriveRush staff make and edit liveries (the policies check private.is_staff).
-- Status and published_at are not granted: going live or retiring is
-- admin_publish_livery / admin_retire_livery.
grant insert (school_id, label, base_color, rail, paint, top_board, banner, posters,
              marks, thumbs)
  on public.school_liveries to authenticated;
grant update (label, base_color, rail, paint, top_board, banner, posters, marks,
              thumbs)
  on public.school_liveries to authenticated;
grant delete on public.school_liveries to authenticated;

-- DriveRush staff run promotions (owner, 2026-12-03; the policies check
-- private.is_staff). Who made a row (created_by) and when a promotion was
-- first on (first_active_at, set by its trigger) are not granted; a
-- promotion keeps its kind and advertiser. The audit is read only.
grant select on public.advertisers to authenticated;
grant insert (name, kind, school_id, contact_name, contact_email, notes)
  on public.advertisers to authenticated;
grant update (name, contact_name, contact_email, notes, archived_at)
  on public.advertisers to authenticated;
grant select on public.promos to authenticated;
grant insert (advertiser_id, slug, title, kind, paint, ink, media, use_school_livery, active,
              starts_at, ends_at, weight, paid_until, amount_kes)
  on public.promos to authenticated;
grant update (slug, title, paint, ink, media, use_school_livery, active, starts_at, ends_at,
              weight, paid_until, amount_kes, archived_at)
  on public.promos to authenticated;
grant delete on public.promos to authenticated;
-- An upsert's DO UPDATE sets every column it sends (promo_id and slot too).
grant select, insert (promo_id, slot, active), update (promo_id, slot, active), delete
  on public.promo_placements to authenticated;
grant select on public.promo_audit_events to authenticated;

-- ── 4. authenticated: reads (row level security picks the rows) ─────────
grant select on public.learner_progress to authenticated;
grant select on public.learner_subscriptions to authenticated;
grant select on public.learner_tracks to authenticated;
grant select on public.catalog_courses, public.catalog_units, public.catalog_challenges,
  public.catalog_levels, public.catalog_level_aliases, public.catalog_signs,
  public.catalog_blocks, public.catalog_skills, public.catalog_meta to authenticated;
grant select on public.learner_events, public.learner_level_progress, public.learner_task_progress,
  public.learner_rule_faults, public.learner_sign_progress, public.learner_mock_results,
  public.learner_daily_activity, public.learner_track_summary, public.learner_block_progress,
  public.learner_skill_progress, public.learner_lesson_progress, public.learner_chapter_progress,
  public.learner_course_progress, public.learner_lesson_attempts to authenticated;
grant select on public.platform_daily_stats to authenticated;
-- Payments: every column but the raw Paystack bodies, the checkout page and
-- the payer's account id (an owner reads the school's payments; the payer's
-- email comes from school_earnings): the pen test, 2026-11-28.
grant select (id, school_id, branch_id, plan_id, amount_kes, driverush_share_kes,
              school_share_kes, fee_kes, self_enrol_fee_kes, self_enrol_cover_kes, deal_percent,
              live_percent, live_share_kes, period, list_price_kes, price_offer_id, provider, provider_ref, status, created_at, settled_at)
  on public.payments to authenticated;
grant select on public.plans to authenticated;
grant select on public.profiles to authenticated;
-- Learner invites: the inviter's own rewards, staff all (no client writes).
grant select on public.referral_rewards to authenticated;
grant select on public.school_branches to authenticated;
grant select on public.school_member_branches to authenticated;
grant select on public.school_member_invites to authenticated;
grant select on public.school_members to authenticated;
grant select on public.school_payment_settings to authenticated;
grant select on public.paystack_banks to authenticated;
grant select on public.school_deals to authenticated;
grant select on public.school_sponsorships to authenticated;
grant select on public.school_student_links to authenticated;
grant select on public.school_audit_events to authenticated;
grant select on public.platform_audit_events to authenticated;
grant select on public.price_offers to authenticated;
grant select on public.learner_acquisition to authenticated;
grant select on public.notification_kinds to authenticated;
grant select on public.notifications to authenticated;
grant select on public.notification_preferences to authenticated;
grant select on public.notification_scopes to authenticated;
grant select on public.school_invite_declines to authenticated;
grant select on public.school_subscriptions to authenticated;
grant select on public.schools to authenticated;
grant select on public.user_roles to authenticated;
-- The ledger: row level security picks the book (staff all, an owner theirs).
grant select on public.ledger_books to authenticated;
grant select on public.ledger_accounts to authenticated;
grant select on public.journal_entries to authenticated;
grant select on public.journal_lines to authenticated;
grant select on public.ledger_periods to authenticated;
grant select on public.revenue_schedules to authenticated;
grant select on public.paystack_settlements to authenticated;

-- ── 5. authenticated: the only direct writes ────────────────────────────
-- (A learner's profile is written only through complete_onboarding and
-- update_my_profile, owner 2026-12-04.)
-- A learner's own saved progress (the app upserts one row per store). An
-- upsert's DO UPDATE sets every column it sends, user_id and store included;
-- the policies keep user_id the caller's own.
grant insert (user_id, track_id, store, data, version) on public.learner_progress to authenticated;
grant update (user_id, track_id, store, data, version) on public.learner_progress to authenticated;
grant delete on public.learner_progress to authenticated;
