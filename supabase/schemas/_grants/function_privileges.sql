-- ===================================================
-- GRANTS: who may execute our functions
-- ===================================================
-- The only place that grants EXECUTE to anon or authenticated. Every other
-- /schemas file grants to service_role at most. The declared intent, with a
-- guard and callers per function, is tests.function_access in
-- supabase/tests/database/000_security_manifest.test.sql; the security_*
-- pgTAP files fail when this file and the manifest disagree.
--
-- An owner-rights (SECURITY DEFINER) function a client can reach lives in
-- schema private, which the Data API does not expose; its Data API name is a
-- SECURITY INVOKER wrapper of the same name in public. The wrapper runs with
-- the caller's rights, so a caller needs EXECUTE on both.
--
-- Listed last in supabase/config.toml schema_paths (with table_privileges.sql)
-- and copied verbatim into a migration whenever it changes.

-- ── 1. Nothing is executable by clients by default ──────────────────────
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema private
  grant execute on functions to service_role;

-- ── 2. Start from nothing ───────────────────────────────────────────────
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;

-- A signed-in client resolves a private function only through a public
-- wrapper or a policy; USAGE lets those calls reach the schema. The Data API
-- does not expose private, so USAGE alone reaches nothing.
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ── 3. Row level security helpers (policies run as the caller) ──────────
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_su() to authenticated;
grant execute on function private.is_school_owner(uuid) to authenticated;
grant execute on function private.is_school_member(uuid) to authenticated;
grant execute on function private.my_school_ids() to authenticated;
grant execute on function private.my_owned_school_ids() to authenticated;
grant execute on function private.can_see_branch(uuid) to service_role;
grant execute on function private.has_school_link(uuid) to authenticated;
grant execute on function private.can_write_progress(uuid, text) to authenticated;

-- ── 3b. Anyone, guests included (public data only) ──────────────────────
grant execute on function public.board_schools() to anon, authenticated;
grant execute on function private.board_schools() to anon, authenticated;
-- Today's prices of DriveRush's own passes (owner, 2026-12-06): /pass, the
-- offer banner and the ad landing page, for guests too.
grant execute on function public.pass_prices() to anon, authenticated;
grant execute on function private.pass_prices() to anon, authenticated;
-- Row level security helper for the public profile and livery policies.
grant execute on function private.is_active_school(uuid) to anon, authenticated;
-- The promotions shown now (exclusive liveries and ads; never the deal).
grant execute on function public.active_promos() to anon, authenticated;
grant execute on function private.active_promos() to anon, authenticated;

-- ── 3c. CHECKs on tables staff write directly (school_liveries) ─────────
-- A CHECK runs its function as the writer. These only test their own
-- arguments (a colour, a media path in the school's folder) and read no
-- table, so any signed-in caller may run them.
grant execute on function private.valid_hex_colour(text) to authenticated;
grant execute on function private.valid_media_path(text, uuid) to authenticated;
grant execute on function private.is_livery_path(text) to authenticated;
grant execute on function private.valid_media_paths(jsonb, uuid) to authenticated;
grant execute on function private.valid_media_ref(jsonb, uuid) to authenticated;
grant execute on function private.valid_paint(jsonb, uuid) to authenticated;
-- The same for promos (staff write them directly) and the promo-media policies.
grant execute on function private.valid_promo_path(text, uuid, text) to authenticated;
grant execute on function private.valid_promo_ref(jsonb, uuid, text) to authenticated;
grant execute on function private.valid_promo_media(jsonb, uuid) to authenticated;
grant execute on function private.is_promo_path(text) to authenticated;

-- ── 4. Learners, with their own session ─────────────────────────────────
grant execute on function public.my_entitlement() to authenticated;
grant execute on function private.my_entitlement() to authenticated;
grant execute on function public.learner_accept_school_link(uuid) to authenticated;
grant execute on function private.learner_accept_school_link(uuid) to authenticated;
grant execute on function public.learner_decline_school_link(uuid) to authenticated;
grant execute on function private.learner_decline_school_link(uuid) to authenticated;
grant execute on function public.my_school_invites() to authenticated;
grant execute on function private.my_school_invites() to authenticated;
grant execute on function public.learner_leave_school(uuid) to authenticated;
grant execute on function private.learner_leave_school(uuid) to authenticated;
grant execute on function public.pass_school_by_code(text) to authenticated;
grant execute on function private.pass_school_by_code(text) to authenticated;
-- The school search on /pass (owner, 2026-12-05): paying schools' names,
-- codes, towns and logos, signed in only.
grant execute on function public.pass_school_search(text) to authenticated;
grant execute on function private.pass_school_search(text) to authenticated;
grant execute on function public.start_pass_checkout(text, text, uuid, uuid) to authenticated;
grant execute on function public.my_pass_offers() to authenticated;
grant execute on function public.my_tracks() to authenticated;
grant execute on function public.record_learner_events(timestamptz, jsonb) to authenticated;
grant execute on function private.record_learner_events(timestamptz, jsonb) to authenticated;
grant execute on function private.my_tracks() to authenticated;
grant execute on function public.my_theory_progress() to authenticated;
grant execute on function private.my_theory_progress() to authenticated;
grant execute on function public.choose_track(uuid) to authenticated;
grant execute on function private.choose_track(uuid) to authenticated;
grant execute on function private.my_pass_offers() to authenticated;
grant execute on function private.start_pass_checkout(text, text, uuid, uuid) to authenticated;
-- Points and leaderboards (owner, 2026-12-03): signed in only since
-- accounts are required (owner, 2026-12-04); no ids, a private learner
-- masked, a school's board only its people (the private bodies check).
grant execute on function public.leaderboard(text, text, uuid, integer) to authenticated;
grant execute on function private.leaderboard(text, text, uuid, integer) to authenticated;
grant execute on function public.my_leaderboard_rank(text, text, uuid) to authenticated;
grant execute on function private.my_leaderboard_rank(text, text, uuid) to authenticated;
grant execute on function public.my_leaderboard_school() to authenticated;
grant execute on function private.my_leaderboard_school() to authenticated;
-- The learner's profile (owner, 2026-12-04): their own, onboarding and
-- settings, whether a username is free, and another learner's card.
grant execute on function public.my_profile() to authenticated;
grant execute on function private.my_profile() to authenticated;
grant execute on function public.username_available(text) to authenticated;
grant execute on function private.username_available(text) to authenticated;
grant execute on function public.complete_onboarding(text, text, boolean) to authenticated;
grant execute on function private.complete_onboarding(text, text, boolean) to authenticated;
grant execute on function public.update_my_profile(text, text, boolean) to authenticated;
grant execute on function private.update_my_profile(text, text, boolean) to authenticated;
grant execute on function public.profile_by_username(text) to authenticated;
grant execute on function private.profile_by_username(text) to authenticated;
-- Learner invites (owner, 2026-12-03): recording who invited them, once,
-- and their own link, friends and days.
grant execute on function public.claim_referral(text) to authenticated;
grant execute on function private.claim_referral(text) to authenticated;
grant execute on function public.my_referrals() to authenticated;
grant execute on function private.my_referrals() to authenticated;

-- ── 5. School owners and admins (each checks the caller's school role) ──
grant execute on function public.school_create_branch(uuid, text, text) to authenticated;
grant execute on function private.school_create_branch(uuid, text, text) to authenticated;
grant execute on function public.school_update_branch(uuid, text, text, boolean) to authenticated;
grant execute on function private.school_update_branch(uuid, text, text, boolean) to authenticated;
grant execute on function public.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to authenticated;
grant execute on function private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to authenticated;
grant execute on function public.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to authenticated;
grant execute on function private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to authenticated;
grant execute on function public.school_add_admin(uuid, text, uuid[]) to authenticated;
grant execute on function private.school_add_admin(uuid, text, uuid[]) to authenticated;
grant execute on function public.school_set_admin_branches(uuid, uuid[]) to authenticated;
grant execute on function private.school_set_admin_branches(uuid, uuid[]) to authenticated;
grant execute on function public.school_remove_admin(uuid) to authenticated;
grant execute on function private.school_remove_admin(uuid) to authenticated;
grant execute on function public.school_cancel_member_invite(uuid) to authenticated;
grant execute on function private.school_cancel_member_invite(uuid) to authenticated;
grant execute on function public.school_add_student(uuid, text) to authenticated;
grant execute on function private.school_add_student(uuid, text) to authenticated;
grant execute on function public.school_add_students(uuid, text[]) to authenticated;
grant execute on function private.school_add_students(uuid, text[]) to authenticated;
grant execute on function public.school_leave_as_admin(uuid) to authenticated;
grant execute on function private.school_leave_as_admin(uuid) to authenticated;
grant execute on function public.school_release_student(uuid) to authenticated;
grant execute on function private.school_release_student(uuid) to authenticated;
grant execute on function public.school_enrol_self_joined(uuid) to authenticated;
grant execute on function private.school_enrol_self_joined(uuid) to authenticated;
grant execute on function public.school_cancel_student_invite(uuid) to authenticated;
grant execute on function private.school_cancel_student_invite(uuid) to authenticated;
grant execute on function public.school_move_student_branch(uuid, uuid) to authenticated;
grant execute on function private.school_move_student_branch(uuid, uuid) to authenticated;
grant execute on function public.school_members_list(uuid) to authenticated;
grant execute on function private.school_members_list(uuid) to authenticated;
grant execute on function public.school_student_progress(uuid, uuid, text) to authenticated;
grant execute on function private.school_student_progress(uuid, uuid, text) to authenticated;
grant execute on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) to authenticated;
grant execute on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) to authenticated;
grant execute on function public.school_invites(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function private.school_invites(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function public.school_invite_counts(uuid) to authenticated;
grant execute on function private.school_invite_counts(uuid) to authenticated;
grant execute on function public.school_student_detail(uuid, uuid) to authenticated;
grant execute on function private.school_student_detail(uuid, uuid) to authenticated;
grant execute on function public.school_class_overview(uuid, uuid) to authenticated;
grant execute on function private.school_class_overview(uuid, uuid) to authenticated;
grant execute on function public.school_theory_overview(uuid, uuid) to authenticated;
grant execute on function private.school_theory_overview(uuid, uuid) to authenticated;
grant execute on function public.school_theory_lesson(uuid, text, uuid) to authenticated;
grant execute on function private.school_theory_lesson(uuid, text, uuid) to authenticated;
grant execute on function public.school_enrolment_weeks(uuid, uuid, integer) to authenticated;
grant execute on function private.school_enrolment_weeks(uuid, uuid, integer) to authenticated;
grant execute on function public.school_revenue_months(uuid, integer) to authenticated;
grant execute on function private.school_revenue_months(uuid, integer) to authenticated;
grant execute on function public.school_branch_compare(uuid, text) to authenticated;
grant execute on function private.school_branch_compare(uuid, text) to authenticated;
grant execute on function public.school_report(uuid, date) to authenticated;
grant execute on function private.school_report(uuid, date) to authenticated;
grant execute on function public.school_pass_info(uuid) to authenticated;
grant execute on function private.school_pass_info(uuid) to authenticated;
grant execute on function public.school_set_pass_price(uuid, integer) to authenticated;
grant execute on function private.school_set_pass_price(uuid, integer) to authenticated;
grant execute on function public.school_withdraw_bank(uuid) to authenticated;
grant execute on function private.school_withdraw_bank(uuid) to authenticated;
grant execute on function public.school_acknowledge_deal(uuid) to authenticated;
grant execute on function private.school_acknowledge_deal(uuid) to authenticated;
grant execute on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.school_resend_student_invite(uuid) to authenticated;
grant execute on function private.school_resend_student_invite(uuid) to authenticated;
grant execute on function public.school_resend_member_invite(uuid) to authenticated;
grant execute on function private.school_resend_member_invite(uuid) to authenticated;
grant execute on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) to authenticated;
-- A person's schools and the invites they accept (owner, 2026-11-30).
grant execute on function public.my_schools() to authenticated;
grant execute on function private.my_schools() to authenticated;
grant execute on function public.my_member_invites() to authenticated;
grant execute on function private.my_member_invites() to authenticated;
grant execute on function public.school_accept_member_invite(uuid) to authenticated;
grant execute on function private.school_accept_member_invite(uuid) to authenticated;
grant execute on function public.school_decline_member_invite(uuid) to authenticated;
grant execute on function private.school_decline_member_invite(uuid) to authenticated;
-- Notifications (owner, 2026-11-30): the caller's own, and their switches.
grant execute on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) to authenticated;
grant execute on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) to authenticated;
grant execute on function public.my_unread_counts() to authenticated;
grant execute on function private.my_unread_counts() to authenticated;
grant execute on function public.mark_notifications_read(uuid[], uuid) to authenticated;
grant execute on function private.mark_notifications_read(uuid[], uuid) to authenticated;
grant execute on function public.my_notification_settings() to authenticated;
grant execute on function private.my_notification_settings() to authenticated;
grant execute on function public.set_notification_preference(text, uuid, boolean, boolean) to authenticated;
grant execute on function private.set_notification_preference(text, uuid, boolean, boolean) to authenticated;
grant execute on function public.set_notification_scope(uuid, text) to authenticated;
grant execute on function private.set_notification_scope(uuid, text) to authenticated;
-- All emails off or on (owner, 2026-12-21): the caller's own address.
grant execute on function public.my_emails_off() to authenticated;
grant execute on function private.my_emails_off() to authenticated;
grant execute on function public.set_my_emails(boolean) to authenticated;
grant execute on function private.set_my_emails(boolean) to authenticated;
-- Web push (owner, 2026-12-12): the caller's own phone and push switches.
grant execute on function public.set_notification_push(text, uuid, boolean) to authenticated;
grant execute on function private.set_notification_push(text, uuid, boolean) to authenticated;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function private.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;
grant execute on function private.remove_push_subscription(text) to authenticated;
-- The audit trail (owner, 2026-11-30): a student's history, the activity.
grant execute on function public.school_student_history(uuid, uuid) to authenticated;
grant execute on function private.school_student_history(uuid, uuid) to authenticated;
grant execute on function public.school_activity(uuid, uuid, text, uuid, integer, integer) to authenticated;
grant execute on function private.school_activity(uuid, uuid, text, uuid, integer, integer) to authenticated;

-- ── 6. DriveRush console (each checks is_staff or is_su) ────────────────
grant execute on function public.admin_create_school(text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_create_school(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_set_school_status(uuid, public.school_status) to authenticated;
grant execute on function private.admin_set_school_status(uuid, public.school_status) to authenticated;
grant execute on function public.admin_hand_over_school(uuid, text, boolean) to authenticated;
grant execute on function private.admin_hand_over_school(uuid, text, boolean) to authenticated;
grant execute on function public.admin_list_schools(text, text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_list_schools(text, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_school_counts() to authenticated;
grant execute on function private.admin_school_counts() to authenticated;
grant execute on function public.admin_livery_draft_get(uuid) to authenticated;
grant execute on function private.admin_livery_draft_get(uuid) to authenticated;
grant execute on function public.admin_publish_livery(uuid) to authenticated;
grant execute on function private.admin_publish_livery(uuid) to authenticated;
grant execute on function public.admin_retire_livery(uuid) to authenticated;
grant execute on function private.admin_retire_livery(uuid) to authenticated;
grant execute on function public.admin_set_sponsorship(uuid, date, date, text) to authenticated;
grant execute on function private.admin_set_sponsorship(uuid, date, date, text) to authenticated;
grant execute on function public.admin_end_sponsorship(uuid) to authenticated;
grant execute on function private.admin_end_sponsorship(uuid) to authenticated;
grant execute on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_school_subaccounts(uuid) to authenticated;
grant execute on function public.admin_paystack_check() to authenticated;
grant execute on function private.admin_paystack_check() to authenticated;
grant execute on function public.admin_run_paystack_check() to authenticated;
grant execute on function private.admin_run_paystack_check() to authenticated;
grant execute on function private.admin_school_subaccounts(uuid) to authenticated;
grant execute on function public.admin_review_bank(uuid, boolean, text) to authenticated;
grant execute on function private.admin_review_bank(uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_school_deal(uuid, integer, date, integer, text) to authenticated;
grant execute on function private.admin_set_school_deal(uuid, integer, date, integer, text) to authenticated;
grant execute on function public.admin_mark_deal_notified(uuid) to authenticated;
grant execute on function public.record_acquisition(text, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function private.record_acquisition(text, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function public.admin_set_plan_price(text, integer) to authenticated;
grant execute on function private.admin_set_plan_price(text, integer) to authenticated;
grant execute on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to authenticated;
grant execute on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to authenticated;
grant execute on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to authenticated;
grant execute on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_stop_price_offer(uuid) to authenticated;
grant execute on function private.admin_stop_price_offer(uuid) to authenticated;
grant execute on function public.admin_grant_time(uuid, integer, integer, text) to authenticated;
grant execute on function private.admin_grant_time(uuid, integer, integer, text) to authenticated;
grant execute on function public.admin_send_free_pass(text, text, integer, text) to authenticated;
grant execute on function private.admin_send_free_pass(text, text, integer, text) to authenticated;
grant execute on function public.admin_resend_free_pass(uuid) to authenticated;
grant execute on function private.admin_resend_free_pass(uuid) to authenticated;
grant execute on function public.admin_withdraw_free_pass(uuid) to authenticated;
grant execute on function private.admin_withdraw_free_pass(uuid) to authenticated;
grant execute on function public.admin_free_passes() to authenticated;
grant execute on function private.admin_free_passes() to authenticated;
grant execute on function public.free_pass_for_me(uuid) to authenticated;
grant execute on function private.free_pass_for_me(uuid) to authenticated;
grant execute on function public.accept_free_pass(uuid) to authenticated;
grant execute on function private.accept_free_pass(uuid) to authenticated;
grant execute on function private.admin_mark_deal_notified(uuid) to authenticated;
grant execute on function public.admin_list_bank_requests() to authenticated;
grant execute on function private.admin_list_bank_requests() to authenticated;
grant execute on function public.admin_list_payments(text, text, integer, integer, uuid) to authenticated;
grant execute on function private.admin_list_payments(text, text, integer, integer, uuid) to authenticated;
grant execute on function public.admin_payment_totals() to authenticated;
grant execute on function private.admin_payment_totals() to authenticated;
grant execute on function public.grant_platform_role(uuid, public.app_role) to authenticated;
grant execute on function private.grant_platform_role(uuid, public.app_role) to authenticated;
grant execute on function public.revoke_platform_role(uuid, public.app_role) to authenticated;
grant execute on function private.revoke_platform_role(uuid, public.app_role) to authenticated;

-- ── 7. Supabase Auth ────────────────────────────────────────────────────
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

-- ── The ledger ──────────────────────────────────────────────────────────
-- Its policy helper; the reports (security invoker: row level security
-- picks the book); DriveRush su's writes (each checks private.is_su).
grant execute on function private.owns_ledger_book(uuid) to authenticated;
grant execute on function public.ledger_trial_balance(uuid, date) to authenticated;
grant execute on function public.ledger_monthly(uuid, date, date) to authenticated;
-- The money pages' reads (owner, 2026-12-09: worked out in Postgres), each
-- security invoker over the reports above and school_earnings.
grant execute on function public.school_statement(uuid, text) to authenticated;
grant execute on function public.finance_overview(text) to authenticated;
grant execute on function public.money_now(uuid) to authenticated;
grant execute on function public.school_earnings_totals(uuid) to authenticated;
grant execute on function public.admin_post_adjustment(uuid, date, text, jsonb) to authenticated;
grant execute on function private.admin_post_adjustment(uuid, date, text, jsonb) to authenticated;
grant execute on function public.admin_record_payout(uuid, text, text, date, numeric, text[]) to authenticated;
grant execute on function private.admin_record_payout(uuid, text, text, date, numeric, text[]) to authenticated;
grant execute on function public.admin_older_payouts_due() to authenticated;
grant execute on function private.admin_older_payouts_due() to authenticated;
grant execute on function public.admin_reverse_entry(uuid, text) to authenticated;
grant execute on function private.admin_reverse_entry(uuid, text) to authenticated;
grant execute on function public.admin_close_period(date, text) to authenticated;
grant execute on function private.admin_close_period(date, text) to authenticated;
grant execute on function public.admin_reopen_period(date, text) to authenticated;
grant execute on function private.admin_reopen_period(date, text) to authenticated;
grant execute on function public.admin_refund_reference(uuid) to authenticated;
grant execute on function private.admin_refund_reference(uuid) to authenticated;
grant execute on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_learner_detail(uuid) to authenticated;
grant execute on function private.admin_learner_detail(uuid) to authenticated;
grant execute on function public.admin_learning_metrics(integer) to authenticated;
grant execute on function private.admin_learning_metrics(integer) to authenticated;
grant execute on function public.admin_conversion(integer) to authenticated;
grant execute on function private.admin_conversion(integer) to authenticated;
grant execute on function public.admin_revenue_months(integer) to authenticated;
grant execute on function private.admin_revenue_months(integer) to authenticated;
grant execute on function public.admin_referral_stats(integer) to authenticated;
grant execute on function private.admin_referral_stats(integer) to authenticated;

-- ── Unit economics (su only; owner, 2026-12-10) ─────────────────────────
grant execute on function public.su_unit_economics(date, date, text, uuid, text, integer, text) to authenticated;
grant execute on function private.su_unit_economics(date, date, text, uuid, text, integer, text) to authenticated;
grant execute on function public.su_unit_economics_breakdown(date, date, uuid, text, integer) to authenticated;
grant execute on function private.su_unit_economics_breakdown(date, date, uuid, text, integer) to authenticated;
grant execute on function public.su_customer_personas(date, date, text, text) to authenticated;
grant execute on function private.su_customer_personas(date, date, text, text) to authenticated;
grant execute on function public.su_cost_categories() to authenticated;
grant execute on function private.su_cost_categories() to authenticated;
grant execute on function public.su_cost_entries(date, date) to authenticated;
grant execute on function private.su_cost_entries(date, date) to authenticated;
grant execute on function public.su_economics_targets() to authenticated;
grant execute on function private.su_economics_targets() to authenticated;
grant execute on function public.su_save_cost_category(uuid, text, text, text, text) to authenticated;
grant execute on function private.su_save_cost_category(uuid, text, text, text, text) to authenticated;
grant execute on function public.su_archive_cost_category(uuid, boolean) to authenticated;
grant execute on function private.su_archive_cost_category(uuid, boolean) to authenticated;
grant execute on function public.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) to authenticated;
grant execute on function private.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) to authenticated;
grant execute on function public.su_delete_cost_entry(uuid) to authenticated;
grant execute on function private.su_delete_cost_entry(uuid) to authenticated;
grant execute on function public.su_save_economics_target(text, text, numeric, numeric, numeric) to authenticated;
grant execute on function private.su_save_economics_target(text, text, numeric, numeric, numeric) to authenticated;

-- Live classes: the live deal and the weekly hours (owner, 2026-12-18;
-- live/functions/live_deal.sql). The owner's switch, staff's switch, the
-- status both dashboards read, and the su's settings.
grant execute on function public.school_set_live(uuid, boolean) to authenticated;
grant execute on function private.school_set_live(uuid, boolean) to authenticated;
grant execute on function public.school_live_status(uuid) to authenticated;
grant execute on function private.school_live_status(uuid) to authenticated;
grant execute on function public.admin_set_school_live(uuid, integer, text) to authenticated;
grant execute on function private.admin_set_school_live(uuid, integer, text) to authenticated;
grant execute on function public.admin_live_schools() to authenticated;
grant execute on function private.admin_live_schools() to authenticated;
grant execute on function public.live_settings_read() to authenticated;
grant execute on function private.live_settings_read() to authenticated;
grant execute on function public.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) to authenticated;
grant execute on function private.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) to authenticated;

-- Bank changes (owner, 2026-12-19; billing/functions/bank_rules.sql): the
-- rules both dashboards show, and staff's early change.
grant execute on function public.school_bank_rules(uuid) to authenticated;
grant execute on function private.school_bank_rules(uuid) to authenticated;
grant execute on function public.admin_allow_bank_change(uuid, text) to authenticated;
grant execute on function private.admin_allow_bank_change(uuid, text) to authenticated;
grant execute on function public.admin_subaccounts_to_verify() to authenticated;
grant execute on function private.admin_subaccounts_to_verify() to authenticated;
