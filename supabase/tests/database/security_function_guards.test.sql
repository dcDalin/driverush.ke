-- ===================================================
-- pgTAP: every client-callable function refuses the wrong caller
-- ===================================================
-- Each guarded function is called by someone it must refuse (SQLSTATE 42501)
-- and by someone it must serve. The last test fails when a guarded function
-- in the manifest has no refusal probe here.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(242);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);

-- Which public functions this file probes for a refusal.
create temp table probed (fn text primary key);
insert into probed values
  ('admin_create_school'), ('admin_set_school_status'),
  ('grant_platform_role'), ('revoke_platform_role'),
  ('school_create_branch'), ('school_update_branch'), ('school_add_admin'),
  ('school_set_admin_branches'), ('school_remove_admin'), ('school_cancel_member_invite'),
  ('school_add_student'), ('school_release_student'), ('school_cancel_student_invite'),
  ('school_enrol_self_joined'),
  ('school_move_student_branch'), ('school_student_progress'), ('school_members_list'),
  ('school_roster'), ('school_student_detail'), ('school_class_overview'),
  ('school_theory_overview'), ('school_theory_lesson'),
  ('school_enrolment_weeks'), ('school_revenue_months'), ('school_branch_compare'), ('school_report'),
  ('admin_conversion'), ('admin_revenue_months'),
  ('school_invites'), ('school_invite_counts'),
  ('admin_list_learners'), ('admin_learner_detail'), ('admin_learning_metrics'),
  ('learner_accept_school_link'), ('learner_decline_school_link'), ('my_entitlement'),
  ('school_update_profile'), ('school_update_branch_details'),
  ('admin_livery_draft_get'), ('admin_publish_livery'), ('admin_retire_livery'),
  ('admin_set_sponsorship'), ('admin_end_sponsorship'),
  ('start_pass_checkout'), ('school_pass_info'), ('school_set_pass_price'), ('school_earnings'), ('school_earnings_totals'),
  ('admin_set_school_payments'), ('my_pass_offers'),
  ('admin_set_school_deal'), ('admin_mark_deal_notified'), ('school_acknowledge_deal'),
  ('school_set_live'), ('admin_set_school_live'), ('school_live_status'),
  ('live_settings_read'), ('admin_set_live_settings'), ('admin_live_schools'),
  ('school_bank_rules'), ('admin_allow_bank_change'), ('admin_subaccounts_to_verify'),
  ('admin_school_subaccounts'), ('school_withdraw_bank'),
  ('admin_paystack_check'), ('admin_run_paystack_check'),
  ('admin_hand_over_school'), ('admin_list_schools'), ('admin_school_counts'),
  ('admin_review_bank'), ('admin_list_bank_requests'), ('admin_list_payments'), ('admin_payment_totals'),
  ('school_resend_student_invite'), ('school_resend_member_invite'),
  ('my_school_invites'), ('learner_leave_school'), ('school_add_students'),
  ('my_tracks'), ('choose_track'), ('record_learner_events'), ('school_leave_as_admin'),
  ('admin_post_adjustment'), ('admin_record_payout'), ('admin_older_payouts_due'), ('admin_reverse_entry'), ('admin_close_period'), ('admin_reopen_period'), ('admin_refund_reference'),
  ('school_student_history'), ('school_activity'),
  ('my_schools'), ('my_member_invites'), ('school_accept_member_invite'), ('school_decline_member_invite'),
  ('my_notifications'), ('my_unread_counts'), ('mark_notifications_read'), ('my_notification_settings'),
  ('set_notification_preference'), ('set_notification_scope'), ('my_theory_progress'),
  ('set_notification_push'), ('save_push_subscription'), ('remove_push_subscription'),
  ('my_emails_off'), ('set_my_emails'),
  ('my_leaderboard_rank'), ('my_leaderboard_school'), ('leaderboard'),
  ('my_profile'), ('username_available'), ('complete_onboarding'), ('update_my_profile'),
  ('profile_by_username'),
  ('claim_referral'), ('my_referrals'), ('admin_referral_stats'),
  ('admin_set_plan_price'), ('admin_set_school_pass_terms'), ('admin_create_price_offer'),
  ('admin_stop_price_offer'), ('admin_grant_time'), ('record_acquisition'),
  ('admin_send_free_pass'), ('admin_resend_free_pass'), ('admin_withdraw_free_pass'), ('admin_free_passes'),
  ('free_pass_for_me'), ('accept_free_pass'),
  ('su_unit_economics'), ('su_unit_economics_breakdown'), ('su_customer_personas'),
  ('su_cost_categories'), ('su_cost_entries'), ('su_economics_targets'),
  ('su_save_cost_category'), ('su_archive_cost_category'), ('su_save_cost_entry'),
  ('su_delete_cost_entry'), ('su_save_economics_target');

-- ── anon can call nothing ──────────────────────────────────────────────
select is(tests.sqlstate_as('anon', 'select public.my_entitlement()'), '42501',
  'anon cannot ask for an entitlement');
select is(tests.sqlstate_as('anon', 'select * from public.my_theory_progress()'), '42501',
  'anon cannot ask for theory progress');
select is(tests.sqlstate_as('anon', format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 'x@y.test')), '42501',
  'anon cannot add a student');
select is(tests.sqlstate_as('anon', $$select public.admin_create_school('New School', 'new-school', 'o@x.test')$$), '42501',
  'anon cannot create a school');

-- ── DriveRush console ──────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select public.admin_create_school('New School', 'new-school', 'o@x.test')$$), '42501',
  'a learner cannot create a school');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), $$select public.admin_create_school('New School', 'new-school', 'o@x.test')$$), '42501',
  'a school owner cannot create a school');
select is(tests.sqlstate_as('otp:' || pg_temp.w('staff'), $$select public.admin_create_school('New School', 'new-school', 'o@x.test')$$), '42501',
  'DriveRush admin on an emailed-code session cannot create a school');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_create_school('New School', 'new-school', 'o@x.test')$$), 'ok',
  'DriveRush admin on a password session creates a school');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_set_school_status(%L, %L)', pg_temp.w('school_a'), 'suspended')), '42501',
  'a school owner cannot suspend their school');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_status(%L, %L)', pg_temp.w('school_a'), 'suspended')), 'ok',
  'DriveRush admin suspends a school');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_hand_over_school(%L, %L)', pg_temp.w('school_a'), 'z@y.test')), '42501',
  'a school owner cannot hand the school to someone else');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.grant_platform_role(%L, %L)', pg_temp.w('learner_free'), 'driverush_admin')), '42501',
  'DriveRush admin cannot grant platform roles');
select is(tests.sqlstate_as(pg_temp.w('su'), format('select public.grant_platform_role(%L, %L)', pg_temp.w('learner_free'), 'driverush_admin')), 'ok',
  'DriveRush su grants a platform role');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.revoke_platform_role(%L, %L)', pg_temp.w('su'), 'driverush_su')), '42501',
  'DriveRush admin cannot revoke a su');
select is(tests.sqlstate_as(pg_temp.w('su'), format('select public.revoke_platform_role(%L, %L)', pg_temp.w('su'), 'driverush_su')), 'P0001',
  'a su cannot revoke their own su');

-- ── School owners ──────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_create_branch(%L, %L, null)', pg_temp.w('school_a'), 'New')), '42501',
  'a branch admin cannot add a branch');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_create_branch(%L, %L, null)', pg_temp.w('school_a'), 'New')), '42501',
  'another school''s owner cannot add a branch');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_create_branch(%L, %L, null)', pg_temp.w('school_a'), 'New')), 'ok',
  'the owner adds a branch');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_update_branch(%L, %L, null, true)', pg_temp.w('a1'), 'Renamed')), '42501',
  'a branch admin cannot rename their branch');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])', pg_temp.w('school_a'), 'n@y.test', pg_temp.w('a1'))), '42501',
  'a branch admin cannot add admins');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])', pg_temp.w('school_a'), 'n@y.test', pg_temp.w('a1'))), 'ok',
  'the owner adds an admin');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_set_admin_branches(%L, array[%L]::uuid[])', pg_temp.w('member_a1'), pg_temp.w('a2'))), '42501',
  'a branch admin cannot widen their own branches');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_remove_admin(%L)', pg_temp.w('member_a1'))), '42501',
  'another school''s owner cannot remove an admin');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_remove_admin(%L)', pg_temp.w('member_a1'))), 'ok',
  'the owner removes an admin');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.school_cancel_member_invite(%L)', gen_random_uuid())), '42501',
  'a learner cannot cancel a member invite');

-- ── School owners and branch admins ────────────────────────────────────
-- An admin runs every branch of their school (owner, 2026-11-30); never
-- another school's, even when they work for both.
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_add_student(%L, %L)', pg_temp.w('a2'), 's@y.test')), 'ok',
  'a branch admin adds a student to another branch of their school');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 's2@y.test')), 'ok',
  'a branch admin adds a student to their own branch');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 's3@y.test')), '42501',
  'another school''s admin cannot add a student');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 's3@y.test')), '42501',
  'another school''s owner cannot add a student');
-- Taking a self-joined learner on (owner, 2026-12-05): the school's own
-- people only; an invited student is refused as not self-joined.
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.school_enrol_self_joined(%L)', pg_temp.w('link_a1'))), '42501',
  'a learner cannot enrol themselves as a school''s own student');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select public.school_enrol_self_joined(%L)', pg_temp.w('link_a1'))), '42501',
  'another school''s admin cannot enrol a school''s student');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_enrol_self_joined(%L)', pg_temp.w('link_a1'))), '42501',
  'DriveRush staff never enrol a school''s student');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_enrol_self_joined(%L)', pg_temp.w('link_a1'))), 'P0001',
  'the school''s admin passes the guard; an invited student is not self-joined');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select public.school_release_student(%L)', pg_temp.w('link_a2'))), '42501',
  'another school''s admin cannot release a student');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_release_student(%L)', pg_temp.w('link_a2'))), 'ok',
  'a branch admin releases a student of another branch');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.school_cancel_student_invite(%L)', pg_temp.w('link_a1'))), '42501',
  'a learner cannot cancel a school''s link');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select public.school_move_student_branch(%L, %L)', pg_temp.w('link_a1'), pg_temp.w('a2'))), '42501',
  'another school''s admin cannot move a student');
select is(tests.sqlstate_as(pg_temp.w('admin_ab'), format('select public.school_move_student_branch(%L, %L)', pg_temp.w('link_a1'), pg_temp.w('b1'))), 'P0001',
  'an admin of two schools cannot move a student into their other school');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_move_student_branch(%L, %L)', pg_temp.w('link_a1'), pg_temp.w('a2'))), 'ok',
  'a branch admin moves a student to another branch');
select is(tests.sqlstate_as(pg_temp.w('admin_a2'), format('select public.school_move_student_branch(%L, %L)', pg_temp.w('link_a1'), pg_temp.w('a1'))), 'ok',
  'and another admin moves them back');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s progress list');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read the progress list');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s roster');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_invites(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s invites');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_invites(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read its invites');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_invite_counts(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot count a school''s invites');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select count(*) from public.school_invite_counts(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s admin cannot count them');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read the roster');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_student_detail(%L, gen_random_uuid())', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read a student''s page');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_student_detail(%L, gen_random_uuid())', pg_temp.w('school_a'))), 'P0002',
  'a student who is not the school''s is not found');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.school_class_overview(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s class overview');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_theory_overview(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read its theory overview');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_theory_lesson(%L, %L)', pg_temp.w('school_a'), 'stop-or-give-way')), '42501',
  'a learner cannot read a school''s lesson block by block');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select count(*) from public.school_theory_overview(%L)', pg_temp.w('school_a'))), 'ok',
  'its own owner can');
-- The value dashboards (owner, 2026-12-03): money is the owner's.
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_enrolment_weeks(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read its new students a week');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select count(*) from public.school_revenue_months(%L)', pg_temp.w('school_a'))), '42501',
  'a school''s admin cannot read its money by month');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_branch_compare(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot compare a school''s branches');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_report(%L, current_date)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read its report');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_report(%L, current_date)', pg_temp.w('school_a'))), 'ok',
  'its own admin can (without the money)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_conversion(30)'), '42501',
  'a school owner cannot read DriveRush''s conversion');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), 'select count(*) from public.admin_revenue_months(6)'), '42501',
  'a learner cannot read DriveRush''s money by month');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.admin_list_learners()'), '42501',
  'a school owner cannot list every learner');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.admin_learner_detail(%L)', pg_temp.w('learner_a2'))), '42501',
  'a learner cannot read another learner in full');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_learning_metrics(30)'), '42501',
  'a school owner cannot read the platform''s numbers');
select is(tests.sqlstate_as('otp:' || pg_temp.w('su'), 'select count(*) from public.admin_list_learners()'), '42501',
  'nor can staff on an emailed-code session');

select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_members_list(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s team');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_members_list(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read the team');
select is(tests.value_as(pg_temp.w('admin_a1'), format('select count(*) from public.school_members_list(%L)', pg_temp.w('school_a'))), '4',
  'an admin reads their school''s team (owner and three admins)');

-- ── Learners ───────────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.learner_accept_school_link(%L)', pg_temp.w('link_a1'))), '42501',
  'a learner cannot accept someone else''s link');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.learner_decline_school_link(%L)', pg_temp.w('link_a1'))), '42501',
  'a learner cannot decline someone else''s link');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), 'select tier from public.my_entitlement()'), 'ok',
  'a learner reads their own entitlement');

-- ── Profiles and branch details (owner or staff) ───────────────────────
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format($$select public.school_update_profile(%L, 'Tag', null, null, null, null, null, '{}', null, null)$$, pg_temp.w('school_a'))), '42501',
  'a branch admin cannot edit the school profile');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format($$select public.school_update_profile(%L, 'Tag', null, null, null, null, null, '{}', null, null)$$, pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot edit the profile');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_update_profile(%L, 'Tag', null, null, null, null, null, '{}', '#aabbcc', null)$$, pg_temp.w('school_a'))), 'ok',
  'the owner edits their school profile');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format($$select public.school_update_branch_details(%L, 'Moi Avenue', -1.28, 36.82, null, null)$$, pg_temp.w('a1'))), '42501',
  'a branch admin cannot edit branch details');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_update_branch_details(%L, 'Moi Avenue', -1.28, 36.82, '0712 345 678', '{"mon": {"open": "08:00", "close": "17:00"}, "sun": null}')$$, pg_temp.w('a1'))), 'ok',
  'the owner sets a branch''s address, pin, phone and hours');
select is(tests.sqlstate_as('anon', 'select public.school_set_logo(gen_random_uuid(), ''logo'', null, null)'), '42501',
  'no client can record a logo path');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_logo(%L, ''logo'', null, null)', pg_temp.w('school_a'))), '42501',
  'not even the school owner (only the server, after its upload)');

-- ── Liveries and sponsorships (staff) ──────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_livery_draft_get(gen_random_uuid())'), '42501',
  'a school owner cannot preview drafts');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_publish_livery(gen_random_uuid())'), '42501',
  'a school owner cannot publish a livery');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_retire_livery(gen_random_uuid())'), '42501',
  'a school owner cannot retire a livery');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_set_sponsorship(%L, current_date, null, null)', pg_temp.w('school_a'))), '42501',
  'a school owner cannot start a sponsorship');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_end_sponsorship(gen_random_uuid())'), '42501',
  'a school owner cannot end a sponsorship');
select is(tests.sqlstate_as('otp:' || pg_temp.w('staff'), format('select public.admin_set_sponsorship(%L, current_date, null, null)', pg_temp.w('school_a'))), '42501',
  'staff on an emailed-code session cannot either');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_sponsorship(%L, current_date, null, null)', pg_temp.w('school_a'))), 'ok',
  'staff on a password session start a sponsorship');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.admin_publish_livery(gen_random_uuid())'), 'P0002',
  'staff publishing a livery that does not exist get not_found');
select is(tests.sqlstate_as('service', 'select public.admin_publish_livery(gen_random_uuid())'), '42501',
  'the service role does not publish: going live is a staff member''s act');
select is(tests.sqlstate_as('anon', 'select jsonb_typeof(public.board_schools())'), 'ok',
  'anyone, guests included, reads the board''s schools');

-- ── Passes and school earnings ─────────────────────────────────────────
select is(tests.sqlstate_as('anon', $$select * from public.start_pass_checkout('learner_pass')$$), '42501',
  'anon cannot start a payment');
select is(tests.sqlstate_as('anon', 'select * from public.my_pass_offers()'), '42501',
  'anon has no pass offers');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select * from public.start_pass_checkout('learner_pass')$$), 'ok',
  'a learner starts a payment for themselves');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select * from public.school_pass_info(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s pass settings');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select * from public.school_pass_info(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read them');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select * from public.school_pass_info(%L)', pg_temp.w('school_a'))), 'ok',
  'a branch admin reads their school''s code and price');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_set_pass_price(%L, 800)', pg_temp.w('school_a'))), '42501',
  'a branch admin cannot set the price');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_set_pass_price(%L, 800)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot set it');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_earnings(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s earnings');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_earnings(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read them');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_earnings_totals(%L)', pg_temp.w('school_a'))), '42501',
  'nor a learner a school''s earnings totals');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.admin_set_school_payments(%L, 'TESTA', 'ACCT_x', null, null, true)$$, pg_temp.w('school_a'))), '42501',
  'a school owner cannot set up their own payments (bank details are staff-only)');
select is(tests.sqlstate_as(pg_temp.w('staff'), format($$select public.admin_set_school_payments(%L, 'TESTA', 'ACCT_x', 'Bank ••1', 'Test School', true)$$, pg_temp.w('school_a'))), '42501',
  'a DriveRush admin cannot set a school''s bank directly (su only)');
select is(tests.sqlstate_as(pg_temp.w('su'), format($$select public.admin_set_school_payments(%L, 'TESTA', 'ACCT_x', 'Bank ••1', 'Test School', true)$$, pg_temp.w('school_a'))), 'ok',
  'DriveRush su set a checked bank directly');
select is(tests.sqlstate_as(pg_temp.w('staff'), format($$select public.admin_set_school_payments(%L, 'TESTA', null, null, null, true)$$, pg_temp.w('school_a'))), 'ok',
  'a DriveRush admin changes a school''s code');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_set_pass_price(%L, 800)', pg_temp.w('school_a'))), '42501',
  'DriveRush staff cannot set a school''s price');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_review_bank(%L, true, null)', pg_temp.w('school_a'))), '42501',
  'a school owner cannot approve their own bank');
-- A school's deal (owner, 2026-12-03): staff set it, the owner reads it.
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_set_school_deal(%L, 10)', pg_temp.w('school_a'))), '42501',
  'a school owner cannot set their own deal');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 40)', pg_temp.w('school_a'))), 'ok',
  'DriveRush staff set a school''s deal');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_mark_deal_notified(%L)', gen_random_uuid())), '42501',
  'a school owner cannot mark a notice sent');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_mark_deal_notified(%L)', gen_random_uuid())), 'ok',
  'staff mark a notice sent');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_acknowledge_deal(%L)',
  (select private.set_school_deal(pg_temp.w('school_a')::uuid, 25, null, null, null)))), '42501',
  'staff cannot say they read a school''s deal');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)',
  (select id from public.school_deals where school_id = pg_temp.w('school_a')::uuid order by created_at desc limit 1))), 'ok',
  'the owner does');
-- ...and keeps it accepted: no new students before (owner, 2026-12-11).
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)',
  (select id from public.school_deals where school_id = pg_temp.w('school_a')::uuid order by created_at desc limit 1)));
-- Live classes (owner, 2026-12-18): the owner switches them, staff switch
-- or change them, the school's team reads them, the su keeps the settings.
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_set_live(%L, true)', pg_temp.w('school_a'))), '42501',
  'an admin cannot switch live classes on');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, true)', pg_temp.w('school_a'))), 'ok',
  'the owner does');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_set_school_live(%L, 10)', pg_temp.w('school_a'))), '42501',
  'an owner cannot use staff''s live switch');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 10)', pg_temp.w('school_a'))), 'ok',
  'staff do');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_live_status(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s live classes');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select count(*) from public.school_live_status(%L)', pg_temp.w('school_a'))), 'ok',
  'its admin can');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.live_settings_read()'), '42501',
  'an owner cannot read the live settings');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.live_settings_read()'), 'ok',
  'staff can');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.admin_set_live_settings(10, 1, 20, 60, 0.50, 1.50, 200, 1.0, 4, 30)'), '42501',
  'a DriveRush admin cannot change the live settings');
select is(tests.sqlstate_as(pg_temp.w('su'), 'select public.admin_set_live_settings(10, 1, 20, 60, 0.50, 1.50, 200, 1.0, 4, 30)'), 'ok',
  'the su does');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.admin_live_schools()'), '42501',
  'an owner cannot list the live schools');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.admin_live_schools()'), 'ok',
  'staff can');
-- Bank changes (owner, 2026-12-19): the rules for the school and staff,
-- an early change staff's alone.
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_bank_rules(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s bank rules');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select count(*) from public.school_bank_rules(%L)', pg_temp.w('school_a'))), 'ok',
  'its admin can');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.admin_allow_bank_change(%L, 'mine')$$, pg_temp.w('school_a'))), '42501',
  'an owner cannot allow themselves an early bank change');
select is(tests.sqlstate_as(pg_temp.w('staff'), format($$select public.admin_allow_bank_change(%L, 'A closed account.')$$, pg_temp.w('school_a'))), 'ok',
  'staff can');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.admin_subaccounts_to_verify()'), '42501',
  'an owner cannot list subaccounts to verify');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.admin_subaccounts_to_verify()'), 'ok',
  'staff can');
-- Paystack's subaccounts are staff's to read; a waiting bank the owner's to withdraw.
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select count(*) from public.admin_school_subaccounts(%L)', pg_temp.w('school_a'))), '42501',
  'a school owner cannot read the school''s Paystack record');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select count(*) from public.admin_school_subaccounts(%L)', pg_temp.w('school_a'))), 'ok',
  'DriveRush staff read it');
-- The check against Paystack is staff's (owner, 2026-12-15).
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_paystack_check()'), '42501',
  'a school owner cannot read the check against Paystack');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.admin_paystack_check()'), 'ok',
  'DriveRush staff read it');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), 'select public.admin_run_paystack_check()'), '42501',
  'a learner cannot run it');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_withdraw_bank(%L)', pg_temp.w('school_a'))), '42501',
  'DriveRush staff never withdraw a school''s bank');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_withdraw_bank(%L)', pg_temp.w('school_a'))), '42501',
  'nor does a branch admin');
-- How a learner first came (owner, 2026-12-06): their own row only.
select is(tests.sqlstate_as('anon', $$select public.record_acquisition('tiktok', 'paid', 'launch')$$), '42501',
  'a guest cannot record how someone came');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select public.record_acquisition('tiktok', 'paid', 'launch', null, 'ttclid', '/start')$$), 'ok',
  'a learner records their own first visit');
-- Prices (owner, 2026-12-06): the su only, never other staff.
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_set_plan_price('learner_pass', 900)$$), '42501',
  'a DriveRush admin cannot set a pass''s price');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_set_plan_price('learner_pass', 900)$$), 'ok',
  'the su sets a pass''s price');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.admin_set_school_pass_terms(200, 6, 25, 100, 6)'), '42501',
  'a DriveRush admin cannot set the school pass''s terms');
select is(tests.sqlstate_as(pg_temp.w('su'), 'select public.admin_set_school_pass_terms(200, 6, 25, 100, 6)'), 'ok',
  'the su sets the school pass''s terms');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_create_price_offer('learner_pass', 10, 'Launch month')$$), '42501',
  'a DriveRush admin cannot run a price offer');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_create_price_offer('learner_pass', 10, 'Launch month')$$), 'ok',
  'the su runs a price offer');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_stop_price_offer(%L)', gen_random_uuid())), '42501',
  'a DriveRush admin cannot stop a price offer');
select is(tests.sqlstate_as(pg_temp.w('su'),
  $$select public.admin_stop_price_offer(public.admin_create_price_offer('learner_pass', 10, 'Launch month'))$$), 'ok',
  'the su stops a price offer');
select is(tests.sqlstate_as(pg_temp.w('staff'), format($$select public.admin_grant_time(%L, 1, 0, 'Test')$$, pg_temp.w('learner_free'))), '42501',
  'a DriveRush admin cannot give free time');
select is(tests.sqlstate_as(pg_temp.w('su'), format($$select public.admin_grant_time(%L, 1, 0, 'Test')$$, pg_temp.w('learner_free'))), 'ok',
  'the su gives a learner free time');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_send_free_pass('tester@guard.test', null, 3, 'Test')$$), '42501',
  'a DriveRush admin cannot send a free pass');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_send_free_pass('tester@guard.test', null, 3, 'Test')$$), 'ok',
  'the su sends a free pass');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_resend_free_pass(%L)', gen_random_uuid())), '42501',
  'a DriveRush admin cannot send a free pass again');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_withdraw_free_pass(%L)', gen_random_uuid())), '42501',
  'a DriveRush admin cannot withdraw a free pass');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.admin_free_passes()'), '42501',
  'a DriveRush admin cannot list free passes');
select is(tests.sqlstate_as('anon', format('select count(*) from public.free_pass_for_me(%L)', gen_random_uuid())), '42501',
  'anon cannot read a free pass');
select is(tests.sqlstate_as(pg_temp.w('learner_free'),
  'select public.accept_free_pass(invite_id) from public.admin_free_passes() limit 1'), '42501',
  'a learner cannot list free passes to take one');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.accept_free_pass(%L)', gen_random_uuid())), '42501',
  'a learner cannot take up a free pass that is not theirs');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.admin_list_bank_requests()'), '42501',
  'a school owner cannot list bank requests');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), $$select count(*) from public.admin_list_payments(null, null, 20, 0)$$), '42501',
  'a school owner cannot list every payment');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), 'select count(*) from public.admin_payment_totals()'), '42501',
  'a learner cannot read DriveRush''s totals');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select * from public.admin_school_counts()'), '42501',
  'a school owner cannot count every school');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select * from public.admin_school_counts()'), 'ok',
  'staff count every school');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select * from public.school_resend_student_invite(%L)', gen_random_uuid())), '42501',
  'a learner cannot send a school''s invite');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select * from public.school_resend_member_invite(%L)', gen_random_uuid())), '42501',
  'a learner cannot send a member invite');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_request_bank(%L, %L, 'ACCT_y', 'Bank ••2', 'X')$$, pg_temp.w('school_a'), pg_temp.w('owner_a'))), '42501',
  'a school owner cannot record a bank request themselves (the server does, after its own checks)');

-- ── Invites, leaving, many students, tracks ─────────────────────────────
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_school_invites()'), '42501',
  'anon has no school invites');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), 'select count(*) from public.my_school_invites()'), 'ok',
  'a learner reads the schools waiting for them');
select is(tests.sqlstate_as(pg_temp.w('learner_a2'), format('select public.learner_leave_school(%L)', pg_temp.w('link_a1'))), '42501',
  'a learner cannot end another learner''s school month');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.learner_leave_school(%L)', pg_temp.w('link_a1'))), '42501',
  'a school owner cannot "leave" for their learner (that is releasing)');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select count(*) from public.school_add_students(%L, array[%L])', pg_temp.w('a1'), 'many@y.test')), '42501',
  'DriveRush staff cannot add students in bulk');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_add_students(%L, array[%L])', pg_temp.w('a1'), 'many@y.test')), '42501',
  'another school''s owner cannot add students to this branch');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select count(*) from public.school_add_students(%L, array[%L, %L])', pg_temp.w('a1'), 'many1@y.test', 'not-an-email')), 'ok',
  'the owner adds students in bulk');
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_tracks()'), '42501',
  'anon has no tracks');
select is(tests.sqlstate_as('anon', $$select public.record_learner_events(now(), '[]'::jsonb)$$), '42501',
  'anon cannot send learner events');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), $$select public.record_learner_events(now(), '[]'::jsonb)$$), 'ok',
  'a learner sends their own events');
select is(tests.sqlstate_as(pg_temp.w('learner_a2'), format('select public.choose_track(%L)', pg_temp.w('track_a1'))), '42501',
  'a learner cannot choose another learner''s track');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.choose_track(%L)', pg_temp.w('track_a1'))), 'ok',
  'a learner chooses their own track');
select is(tests.sqlstate_as('anon', format('select public.school_leave_as_admin(%L)', pg_temp.w('school_a'))), '42501',
  'anon cannot leave a school');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_leave_as_admin(%L)', pg_temp.w('school_a'))), 'P0001',
  'a school owner cannot leave their own school (not_admin)');

-- ── The ledger: su writes ──────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('staff'), format($$select public.admin_post_adjustment(%L, current_date, 'A reason here', '[]'::jsonb)$$,
  private.ledger_platform_book())), '42501', 'a DriveRush admin cannot post an adjusting entry (su only)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.admin_post_adjustment(%L, current_date, 'A reason here', '[]'::jsonb)$$,
  private.ledger_school_book(pg_temp.w('school_a')::uuid))), '42501', 'a school owner cannot post to their own book');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_record_payout(null, '1556840', '12345', current_date, 10, '{dr_x}')$$), '42501',
  'a DriveRush admin cannot record an older business''s payout (su only)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.admin_record_payout(%L, '1556840', '12345', current_date, 10, '{dr_x}')$$,
  pg_temp.w('school_a'))), '42501', 'a school owner cannot record a payout to their own book');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select * from public.admin_older_payouts_due()'), '42501',
  'a school owner cannot read the older business''s payouts to record');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_reverse_entry(%L, %L)', gen_random_uuid(), 'A reason here')), '42501',
  'a DriveRush admin cannot reverse an entry (su only)');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_close_period('2026-01-01', 'Month end')$$), '42501',
  'a DriveRush admin cannot close a month (su only)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), $$select public.admin_reopen_period('2026-01-01', 'Mistake here')$$), '42501',
  'a school owner cannot reopen a month');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_close_period('2026-01-01', 'Month end')$$), 'ok',
  'DriveRush su closes a past month');

-- ── Coverage ───────────────────────────────────────────────────────────
-- ── The audit trail (owner, 2026-11-30) ─────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_student_history(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_a1'))), '42501',
  'a learner cannot read a student''s history, even their own');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_student_history(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_a1'))), '42501',
  'another school''s owner cannot read a student''s history');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_activity(%L)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s activity');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select count(*) from public.school_activity(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s admin cannot read a school''s activity');
select is(tests.sqlstate_as('anon', format('select count(*) from public.school_activity(%L)', pg_temp.w('school_a'))), '42501',
  'anon cannot read a school''s activity');

-- ── A person's schools and invites (owner, 2026-11-30) ──────────────────
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_schools()'), '42501',
  'anon has no schools to list');
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_member_invites()'), '42501',
  'anon has no invites to list');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.school_accept_member_invite(%L)', gen_random_uuid())), '42501',
  'no one accepts an invite that is not theirs');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.school_decline_member_invite(%L)', gen_random_uuid())), '42501',
  'no one declines an invite that is not theirs');

-- ── Notifications: never anyone else's (owner, 2026-11-30) ──────────────
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_notifications()'), '42501',
  'anon has no notifications');
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_unread_counts()'), '42501',
  'anon has no unread count');
select is(tests.sqlstate_as('anon', 'select public.mark_notifications_read()'), '42501',
  'anon marks nothing read');
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_notification_settings()'), '42501',
  'anon has no settings');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select public.set_notification_preference('student_invited', %L, true, true)$$, pg_temp.w('school_a'))), '42501',
  'a learner cannot set a switch for a school they do not run');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format($$select public.set_notification_scope(%L, 'all')$$, pg_temp.w('school_a'))), '42501',
  'another school''s admin cannot set a scope for this school');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select public.set_notification_push('student_invited', %L, true)$$, pg_temp.w('school_a'))), '42501',
  'a learner cannot set push for a school they do not run');
select is(tests.sqlstate_as('anon', $$select public.save_push_subscription('https://push.example/x', repeat('a', 87), repeat('b', 22))$$), '42501',
  'anon cannot save a phone for push');
select is(tests.sqlstate_as('anon', $$select public.remove_push_subscription('https://push.example/x')$$), '42501',
  'anon cannot remove a phone');
select is(tests.sqlstate_as('anon', 'select public.my_emails_off()'), '42501',
  'anon has no email switch to read');
select is(tests.sqlstate_as('anon', 'select public.set_my_emails(false)'), '42501',
  'anon cannot turn anyone''s emails off');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select public.set_link_emails(gen_random_uuid(), null, true, 'link')$$), '42501',
  'only the server turns emails off from a link');

-- ── Leaderboards (owner, 2026-12-03): a school's board is its people's ──
select is(tests.sqlstate_as('anon', $$select count(*) from public.my_leaderboard_rank('all', 'week')$$), '42501',
  'anon has no rank');
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_leaderboard_school()'), '42501',
  'anon has no school board');
select is(tests.sqlstate_as('anon', $$select count(*) from public.leaderboard('all', 'week')$$), '42501',
  'anon cannot look at the leaderboards (accounts are required, owner 2026-12-04)');

-- ── Profiles (owner, 2026-12-04): signed in only, each their own ───────
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_profile()'), '42501',
  'anon has no profile');
select is(tests.sqlstate_as('anon', $$select public.username_available('mark')$$), '42501',
  'anon cannot ask whether a username is free');
select is(tests.sqlstate_as('anon', $$select public.complete_onboarding('Mark Kamau', 'markk', false)$$), '42501',
  'anon cannot onboard');
select is(tests.sqlstate_as('anon', $$select public.update_my_profile('Mark Kamau')$$), '42501',
  'anon changes no profile');
select is(tests.sqlstate_as('anon', $$select count(*) from public.profile_by_username('markk')$$), '42501',
  'anon cannot look at a profile');
select is(tests.sqlstate_as('anon', format($$select count(*) from public.leaderboard('all', 'week', %L)$$, pg_temp.w('school_a'))), '42501',
  'anon cannot look at a school''s board');
select is(tests.sqlstate_as(pg_temp.w('learner_b'), format($$select count(*) from public.leaderboard('all', 'week', %L)$$, pg_temp.w('school_a'))), '42501',
  'another school''s student cannot look at a school''s board');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format($$select count(*) from public.my_leaderboard_rank('all', 'all', %L)$$, pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot ask for a rank on a school''s board');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format($$select count(*) from public.leaderboard('all', 'week', %L)$$, pg_temp.w('school_a'))), 'ok',
  'a current student looks at their school''s board');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select count(*) from public.leaderboard('all', 'week')$$), 'ok',
  'any signed-in learner looks at the everyone board');

-- ── Unit economics (owner, 2026-12-10): the su only, never other staff ───
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.su_unit_economics(current_date - 29, current_date)'), '42501',
  'a DriveRush admin cannot read unit economics');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.su_unit_economics(current_date - 29, current_date)'), '42501',
  'a school owner cannot read unit economics');
select is(tests.sqlstate_as(pg_temp.w('su'), 'select public.su_unit_economics(current_date - 29, current_date)'), 'ok',
  'the su reads unit economics');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.su_unit_economics_breakdown(current_date - 29, current_date)'), '42501',
  'a DriveRush admin cannot read the breakdown');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), 'select public.su_customer_personas(current_date - 29, current_date)'), '42501',
  'a learner cannot read the personas');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.su_cost_categories()'), '42501',
  'a DriveRush admin cannot list spend categories');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.su_cost_entries(current_date - 29, current_date)'), '42501',
  'a DriveRush admin cannot list spend');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.su_economics_targets()'), '42501',
  'a DriveRush admin cannot read the targets');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.su_save_cost_category(null, 'Billboards', 'acquisition', 'learners')$$), '42501',
  'a DriveRush admin cannot add a spend category');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.su_archive_cost_category(%L, true)', gen_random_uuid())), '42501',
  'a DriveRush admin cannot archive a spend category');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.su_save_cost_entry(null, %L, current_date, current_date, 500)', gen_random_uuid())), '42501',
  'a DriveRush admin cannot add spend');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.su_delete_cost_entry(%L)', gen_random_uuid())), '42501',
  'a DriveRush admin cannot remove spend');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.su_save_economics_target('learners', 'ltv_cac', 5, 2)$$), '42501',
  'a DriveRush admin cannot change a target');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.su_save_economics_target('learners', 'ltv_cac', 5, 2)$$), 'ok',
  'the su changes a target');

-- ── Learner invites (owner, 2026-12-03): one's own, staff the numbers ────
select is(tests.sqlstate_as('anon', $$select public.claim_referral('ABCDEFGH')$$), '42501',
  'anon records no invite');
select is(tests.sqlstate_as('anon', 'select count(*) from public.my_referrals()'), '42501',
  'anon has no invites');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), 'select count(*) from public.admin_referral_stats(30)'), '42501',
  'a learner cannot read the invite numbers');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.admin_referral_stats(30)'), '42501',
  'a school owner cannot read the invite numbers');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.admin_referral_stats(30)'), 'ok',
  'DriveRush staff read the invite numbers');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), 'select count(*) from public.my_referrals()'), 'ok',
  'a learner reads their own invites');

select is_empty(
  $$ select fn from tests.function_access
      where access in ('anon', 'authenticated') and guard not in ('none', 'public')
        and fn not like 'private.%'
        and split_part(fn, '(', 1) not in (select fn from probed) $$,
  'every guarded client-callable function has a refusal probe in this file'
);

select * from finish();
rollback;
