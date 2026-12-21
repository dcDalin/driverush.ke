-- ===================================================
-- pgTAP: the security manifest (runs first)
-- ===================================================
-- The declared access for every function, table and policy we own. The
-- security_*.test.sql files compare the live database against these rows.
-- The grants that enforce it live in supabase/schemas/_grants/. How to add a
-- row: supabase/schemas/README.md.
--
-- The manifest and the helpers are committed (no transaction around them)
-- because the other files read them; zzz_security_teardown drops them again.
--
-- access: who may execute the function
--   anon           anon, authenticated and service_role
--   authenticated  authenticated and service_role (a signed-in caller)
--   service_role   service_role only (other functions, the payment flow)
--   trigger        a trigger function
--   auth_hook      supabase_auth_admin and service_role (the token hook)
-- guard: the check inside the body
--   none     the grant is the gate (service_role only)
--   public   safe for any caller: answers only for the caller
--   self     acts only on the caller's own rows (auth.uid())
--   school   the caller's school role (owner, branch admin) or DriveRush staff
--   admin    DriveRush su or admin (private.is_staff)
--   su       DriveRush su only (private.is_su)
-- fn is `name(argument types)` as format('%s(%s)', proname,
-- oidvectortypes(proargtypes)) prints it with search_path public, and
-- `private.name(argument types)` for a function in schema private.
-- ===================================================

drop schema if exists tests cascade;
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

create table tests.function_access (
  fn text primary key,
  access text not null check (access in ('anon', 'authenticated', 'service_role', 'trigger', 'auth_hook')),
  guard text not null check (guard in ('none', 'public', 'self', 'school', 'admin', 'su')),
  guard_detail text not null,
  callers text not null
);

insert into tests.function_access (fn, access, guard, guard_detail, callers) values
  -- DriveRush console
  ('admin_create_school(text, text, text, integer, integer)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_create_school(text, text, text, integer, integer)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_set_school_status(uuid, school_status)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_set_school_status(uuid, school_status)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_hand_over_school(uuid, text, boolean)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_hand_over_school(uuid, text, boolean)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('school_resend_student_invite(uuid)', 'authenticated', 'admin', 'private.can_manage_branch', 'school dashboard (session)'),
  ('private.school_resend_student_invite(uuid)', 'authenticated', 'admin', 'private.can_manage_branch', 'school dashboard (session)'),
  ('school_resend_member_invite(uuid)', 'authenticated', 'admin', 'private.can_manage_school; owner invites private.is_staff', 'school dashboard, console (session)'),
  ('private.school_resend_member_invite(uuid)', 'authenticated', 'admin', 'private.can_manage_school; owner invites private.is_staff', 'school dashboard, console (session)'),
  ('admin_list_schools(text, text, text, text, integer, integer)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_list_schools(text, text, text, text, integer, integer)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_school_counts()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_school_counts()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_livery_draft_get(uuid)', 'authenticated', 'admin', 'private.is_staff', 'board ?livery= preview (staff session)'),
  ('private.admin_livery_draft_get(uuid)', 'authenticated', 'admin', 'private.is_staff', 'board ?livery= preview (staff session)'),
  ('admin_publish_livery(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session); livery:publish --live (staff session)'),
  ('private.admin_publish_livery(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session); livery:publish --live (staff session)'),
  ('admin_retire_livery(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_retire_livery(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_set_sponsorship(uuid, date, date, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_set_sponsorship(uuid, date, date, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_end_sponsorship(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_end_sponsorship(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_set_school_payments(uuid, text, text, text, text, boolean)', 'authenticated', 'admin', 'private.is_staff; a new bank private.is_su', 'DriveRush console (session)'),
  ('private.admin_set_school_payments(uuid, text, text, text, text, boolean)', 'authenticated', 'admin', 'private.is_staff; a new bank private.is_su', 'DriveRush console (session)'),
  ('admin_review_bank(uuid, boolean, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_review_bank(uuid, boolean, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_set_school_deal(uuid, integer, date, integer, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session); the seed'),
  ('private.admin_set_school_deal(uuid, integer, date, integer, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session); the seed'),
  ('admin_mark_deal_notified(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session, after the email)'),
  ('private.admin_mark_deal_notified(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session, after the email)'),
  ('admin_list_bank_requests()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_school_subaccounts(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments tab (/api/school-subaccounts)'),
  ('admin_paystack_check()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Finance overview'),
  ('private.admin_paystack_check()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Finance overview'),
  ('admin_run_paystack_check()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Finance overview (Check now)'),
  ('private.admin_run_paystack_check()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Finance overview (Check now)'),
  ('private.record_paystack_check(timestamp with time zone, timestamp with time zone, jsonb, numeric, text[], timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'tests'),
  ('private.paystack_payment_issues(timestamp with time zone, timestamp with time zone, jsonb)', 'service_role', 'none', 'the grant is the gate', 'record_paystack_check, finish_paystack_job'),
  ('private.paystack_book_issues(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'record_paystack_check, finish_paystack_run'),
  ('private.paystack_problem_issues(text[])', 'service_role', 'none', 'the grant is the gate', 'record_paystack_check, finish_paystack_job'),
  ('private.save_paystack_check(timestamp with time zone, timestamp with time zone, integer, numeric, jsonb, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'record_paystack_check, finish_paystack_run'),
  ('private.working_days_after(date, date)', 'service_role', 'none', 'the grant is the gate', 'paystack_book_issues'),
  ('private.paystack_since()', 'service_role', 'none', 'the grant is the gate', 'paystack_payment_issues, paystack_book_issues, schools_with_money_in_flight, start_paystack_run, paystack_expected, paystack_sweep_due, subaccount_is_current, admin_paystack_check'),
  ('private.subaccount_is_current(text)', 'service_role', 'none', 'the grant is the gate', 'school_takes_payments, schools_with_money_in_flight, claim_paystack_jobs'),
  ('private.payment_jobs_ready()', 'service_role', 'none', 'the grant is the gate', 'start_paystack_run, admin_run_paystack_check'),
  ('private.schools_with_money_in_flight(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'start_paystack_run'),
  ('private.start_paystack_run(text, timestamp with time zone, boolean)', 'service_role', 'none', 'the grant is the gate', 'pg_cron payment-checks, admin_run_paystack_check, start_paystack_run'),
  ('start_paystack_run()', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, check)'),
  ('private.claim_paystack_jobs(integer)', 'service_role', 'none', 'the grant is the gate', 'claim_paystack_jobs'),
  ('claim_paystack_jobs(integer)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, queue)'),
  ('private.finish_paystack_job(bigint, uuid, text, timestamp with time zone, timestamp with time zone, jsonb)', 'service_role', 'none', 'the grant is the gate', 'finish_paystack_job'),
  ('finish_paystack_job(bigint, uuid, text, jsonb, timestamp with time zone, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, queue)'),
  ('private.count_paystack_job(uuid, jsonb, integer, boolean, numeric)', 'service_role', 'none', 'the grant is the gate', 'finish_paystack_job, claim_paystack_jobs'),
  ('private.finish_paystack_run(uuid, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'count_paystack_job, start_paystack_run'),
  ('private.remember_subaccount_number(text, text)', 'service_role', 'none', 'the grant is the gate', 'remember_subaccount_number'),
  ('remember_subaccount_number(text, text)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, queue)'),
  ('private.settlements_elsewhere(text[], uuid)', 'service_role', 'none', 'the grant is the gate', 'settlements_elsewhere'),
  ('settlements_elsewhere(text[], uuid)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, queue)'),
  ('continue_paystack_queue()', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, queue)'),
  ('private.admin_school_subaccounts(uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments tab (/api/school-subaccounts)'),
  ('private.admin_list_bank_requests()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_list_payments(text, text, integer, integer, uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_list_payments(text, text, integer, integer, uuid)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_payment_totals()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_payment_totals()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('grant_platform_role(uuid, app_role)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.grant_platform_role(uuid, app_role)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('revoke_platform_role(uuid, app_role)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.revoke_platform_role(uuid, app_role)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  -- School owners
  ('school_create_branch(uuid, text, text)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('private.school_create_branch(uuid, text, text)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('school_update_branch(uuid, text, text, boolean)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('private.school_update_branch(uuid, text, text, boolean)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('school_update_branch_details(uuid, text, double precision, double precision, text, jsonb)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard, DriveRush console (session)'),
  ('private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard, DriveRush console (session)'),
  ('school_add_admin(uuid, text, uuid[])', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('private.school_add_admin(uuid, text, uuid[])', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('school_set_admin_branches(uuid, uuid[])', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('private.school_set_admin_branches(uuid, uuid[])', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('school_remove_admin(uuid)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('private.school_remove_admin(uuid)', 'authenticated', 'school', 'private.can_manage_school (owner or staff)', 'school dashboard (session)'),
  ('school_cancel_member_invite(uuid)', 'authenticated', 'school', 'private.can_manage_school (owner or staff; owner invites staff only)', 'school dashboard (session)'),
  ('private.school_cancel_member_invite(uuid)', 'authenticated', 'school', 'private.can_manage_school (owner or staff; owner invites staff only)', 'school dashboard (session)'),
  ('school_members_list(uuid)', 'authenticated', 'school', 'is_school_member or is_staff', 'school dashboard (session)'),
  ('private.school_members_list(uuid)', 'authenticated', 'school', 'is_school_member or is_staff', 'school dashboard (session)'),
  ('school_set_pass_price(uuid, integer)', 'authenticated', 'school', 'private.owns_open_school (the owner, never staff)', 'school dashboard (session)'),
  ('private.school_set_pass_price(uuid, integer)', 'authenticated', 'school', 'private.owns_open_school (the owner, never staff)', 'school dashboard (session)'),
  ('school_acknowledge_deal(uuid)', 'authenticated', 'school', 'private.is_school_owner (the owner only, never staff)', 'school dashboard Agreement page (session)'),
  ('school_withdraw_bank(uuid)', 'authenticated', 'school', 'private.is_school_owner (the owner only, never staff)', 'school dashboard Passes, withdraw a waiting bank (session)'),
  ('private.school_withdraw_bank(uuid)', 'authenticated', 'school', 'private.is_school_owner (the owner only, never staff)', 'school dashboard Passes, withdraw a waiting bank (session)'),
  ('private.school_acknowledge_deal(uuid)', 'authenticated', 'school', 'private.is_school_owner (the owner only, never staff)', 'school dashboard Agreement page (session)'),
  ('school_pass_info(uuid)', 'authenticated', 'school', 'is_school_member or is_staff; bank label to owner and staff', 'school dashboard (session)'),
  ('private.school_pass_info(uuid)', 'authenticated', 'school', 'is_school_member or is_staff; bank label to owner and staff', 'school dashboard (session)'),
  ('school_earnings(uuid, uuid, timestamp with time zone, timestamp with time zone)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'school dashboard (session)'),
  ('private.school_earnings(uuid, uuid, timestamp with time zone, timestamp with time zone)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'school dashboard (session)'),
  -- School owners and branch admins
  ('school_add_student(uuid, text)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('private.school_add_student(uuid, text)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('school_release_student(uuid)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('private.school_release_student(uuid)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('school_enrol_self_joined(uuid)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('private.school_enrol_self_joined(uuid)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('school_cancel_student_invite(uuid)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('private.school_cancel_student_invite(uuid)', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin; not staff)', 'school dashboard (session)'),
  ('school_move_student_branch(uuid, uuid)', 'authenticated', 'school', 'private.can_manage_branch on both branches', 'school dashboard (session)'),
  ('private.school_move_student_branch(uuid, uuid)', 'authenticated', 'school', 'private.can_manage_branch on both branches', 'school dashboard (session)'),
  ('school_student_progress(uuid, uuid, text)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'school dashboard (session)'),
  ('private.school_student_progress(uuid, uuid, text)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'school dashboard (session)'),
  ('school_invites(uuid, text, text, text, integer, integer)', 'authenticated', 'school', 'is_school_member or is_staff; team invites only for the owner and staff', 'Invites page, console (session)'),
  ('private.school_invites(uuid, text, text, text, integer, integer)', 'authenticated', 'school', 'is_school_member or is_staff; team invites only for the owner and staff', 'Invites page, console (session)'),
  ('school_invite_counts(uuid)', 'authenticated', 'school', 'is_school_member or is_staff; team invites only for the owner and staff', 'Invites page, console (session)'),
  ('private.school_invite_counts(uuid)', 'authenticated', 'school', 'is_school_member or is_staff; team invites only for the owner and staff', 'Invites page, console (session)'),
  ('private.invite_lifetime()', 'service_role', 'none', '', 'a constant: how long an invite stays open'),
  ('school_roster(uuid, uuid, text, text, text, integer, integer, text)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'Students page, CSV, console (session)'),
  ('private.school_roster(uuid, uuid, text, text, text, integer, integer, text)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'Students page, CSV, console (session)'),
  ('school_student_detail(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; the link is the school''s', 'student page, console (session)'),
  ('private.school_student_detail(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; the link is the school''s', 'student page, console (session)'),
  -- The audit trail (owner, 2026-11-30)
  ('school_student_history(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; the link is the school''s', 'student page, console (session)'),
  ('private.school_student_history(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; the link is the school''s', 'student page, console (session)'),
  ('school_activity(uuid, uuid, text, uuid, integer, integer)', 'authenticated', 'school', 'owner or staff every row; an admin their own rows', 'Activity page, console (session)'),
  ('private.school_activity(uuid, uuid, text, uuid, integer, integer)', 'authenticated', 'school', 'owner or staff every row; an admin their own rows', 'Activity page, console (session)'),
  ('private.audit(uuid, school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, audit_actor_role)', 'service_role', 'none', 'the grant is the gate', 'every function that changes a school'),
  ('private.audit_role(uuid, uuid)', 'service_role', 'none', 'the grant is the gate', 'private.audit'),
  -- Notifications (owner, 2026-11-30)
  ('my_notifications(uuid, boolean, timestamp with time zone, integer, uuid)', 'authenticated', 'self', 'the caller''s own rows', 'the bell, /account/notifications (session)'),
  ('private.my_notifications(uuid, boolean, timestamp with time zone, integer, uuid)', 'authenticated', 'self', 'the caller''s own rows', 'the bell, /account/notifications (session)'),
  ('my_unread_counts()', 'authenticated', 'self', 'the caller''s own rows', 'the bells, the switcher (session)'),
  ('private.my_unread_counts()', 'authenticated', 'self', 'the caller''s own rows', 'the bells, the switcher (session)'),
  ('mark_notifications_read(uuid[], uuid)', 'authenticated', 'self', 'recipient_id = auth.uid()', 'the bell (session)'),
  ('private.mark_notifications_read(uuid[], uuid)', 'authenticated', 'self', 'recipient_id = auth.uid()', 'the bell (session)'),
  ('my_notification_settings()', 'authenticated', 'self', 'the caller''s own preferences', 'notification settings (session)'),
  ('private.my_notification_settings()', 'authenticated', 'self', 'the caller''s own preferences', 'notification settings (session)'),
  ('set_notification_preference(text, uuid, boolean, boolean)', 'authenticated', 'self', 'their own row; a school''s only if they run it', 'notification settings (session)'),
  ('private.set_notification_preference(text, uuid, boolean, boolean)', 'authenticated', 'self', 'their own row; a school''s only if they run it', 'notification settings (session)'),
  ('my_emails_off()', 'authenticated', 'self', 'the caller''s own address', 'notification settings (session)'),
  ('private.my_emails_off()', 'authenticated', 'self', 'the caller''s own address', 'notification settings (session)'),
  ('set_my_emails(boolean)', 'authenticated', 'self', 'the caller''s own address', 'notification settings (session)'),
  ('private.set_my_emails(boolean)', 'authenticated', 'self', 'the caller''s own address', 'notification settings (session)'),
  ('link_emails_off(uuid, uuid)', 'service_role', 'none', 'the grant is the gate', '/account/notifications/unsubscribe (server, after the token)'),
  ('private.link_emails_off(uuid, uuid)', 'service_role', 'none', 'the grant is the gate', 'link_emails_off'),
  ('set_link_emails(uuid, uuid, boolean, text)', 'service_role', 'none', 'the grant is the gate', '/account/notifications/unsubscribe (server, after the token)'),
  ('private.set_link_emails(uuid, uuid, boolean, text)', 'service_role', 'none', 'the grant is the gate', 'set_link_emails'),
  ('private.link_email_address(uuid, uuid)', 'service_role', 'none', 'the grant is the gate', 'link_emails_off, set_link_emails'),
  ('private.essential_email(text)', 'service_role', 'none', 'the grant is the gate', 'queue_email, claim_outbound_emails'),
  ('private.email_address_unsubscribed(text)', 'service_role', 'none', 'the grant is the gate', 'queue_email, claim_outbound_emails'),
  ('private.emails_off_for(uuid)', 'service_role', 'none', 'the grant is the gate', 'notify, notify_nudges, notify_week_recap, ack_notification_push, claim_notification_emails'),
  ('set_notification_push(text, uuid, boolean)', 'authenticated', 'self', 'their own row; a school''s only if they run it', 'notification settings (session)'),
  ('private.set_notification_push(text, uuid, boolean)', 'authenticated', 'self', 'their own row; a school''s only if they run it', 'notification settings (session)'),
  ('save_push_subscription(text, text, text, text)', 'authenticated', 'self', 'the caller''s own phone', 'database/notifications/push.ts (session)'),
  ('private.save_push_subscription(text, text, text, text)', 'authenticated', 'self', 'the caller''s own phone', 'database/notifications/push.ts (session)'),
  ('remove_push_subscription(text)', 'authenticated', 'self', 'only the caller''s own phone', 'database/notifications/push.ts (session)'),
  ('private.remove_push_subscription(text)', 'authenticated', 'self', 'only the caller''s own phone', 'database/notifications/push.ts (session)'),
  ('set_notification_scope(uuid, text)', 'authenticated', 'self', 'their own row, a school they run', 'notification settings (session)'),
  ('private.set_notification_scope(uuid, text)', 'authenticated', 'self', 'their own row, a school they run', 'notification settings (session)'),
  ('private.notification_kinds_sync(jsonb)', 'service_role', 'none', 'the grant is the gate', 'the *_notification_kinds.sql migrations, the full seed'),
  ('private.notification_switches(uuid, text, uuid)', 'service_role', 'none', 'the grant is the gate', 'private.notify'),
  ('private.notify_school_people(uuid, uuid, uuid, school_role[])', 'service_role', 'none', 'the grant is the gate', 'route_audit_event, notify_daily'),
  ('private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid)', 'service_role', 'none', 'the grant is the gate', 'route_audit_event, notify_daily'),
  ('private.staff_people()', 'service_role', 'none', 'the grant is the gate', 'route_audit_event'),
  ('private.person_name(uuid)', 'service_role', 'none', 'the grant is the gate', 'route_audit_event, notify_daily'),
  ('private.route_audit_event()', 'trigger', 'none', 'the grant is the gate', 'trigger on school_audit_events'),
  ('set_job_secret(text, text)', 'service_role', 'none', 'the grant is the gate', 'npm run setup:production (scripts/jobs-push.ts)'),
  ('private.set_job_secret(text, text)', 'service_role', 'none', 'the grant is the gate', 'the deploy, db:start, the seeds'),
  ('setup_jobs()', 'service_role', 'none', 'the grant is the gate', 'npm run setup:production (scripts/jobs-push.ts)'),
  ('private.setup_jobs()', 'service_role', 'none', 'the grant is the gate', 'the seeds, setup_jobs'),
  ('private.kick_notification_emails()', 'service_role', 'none', 'the grant is the gate', 'pg_cron notification-emails'),
  ('private.kick_payment_jobs(text)', 'service_role', 'none', 'the grant is the gate', 'pg_cron payment-reconcile, payment-daily, payment-queue; start_paystack_run, continue_paystack_queue'),
  ('private.payment_check_due(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'kick_payment_jobs'),
  ('private.claim_payment_checks(integer, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'claim_payment_checks'),
  ('claim_payment_checks(integer)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs)'),
  ('private.replace_paystack_banks(jsonb)', 'service_role', 'none', 'the grant is the gate', 'replace_paystack_banks'),
  ('replace_paystack_banks(jsonb)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, daily)'),
  ('private.recorded_settlements(text[])', 'service_role', 'none', 'the grant is the gate', 'recorded_settlements'),
  ('private.request_paystack_sync(uuid)', 'service_role', 'none', 'the grant is the gate', 'paystack_sync_trigger, record_school_subaccount'),
  ('private.record_school_subaccount(uuid, text, text, uuid)', 'service_role', 'none', 'the grant is the gate', 'record_school_subaccount'),
  ('record_school_subaccount(uuid, text, text, uuid)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (a new subaccount; the sweep, one found)'),
  ('private.paystack_school_details(uuid)', 'service_role', 'none', 'the grant is the gate', 'paystack_expected, paystack_school_details'),
  ('paystack_school_details(uuid)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (a new subaccount)'),
  ('private.paystack_expected(uuid)', 'service_role', 'none', 'the grant is the gate', 'paystack_expected'),
  ('paystack_expected(uuid)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (paystack-sync.ts)'),
  ('private.record_paystack_state(text, integer, boolean, boolean, text, text[], text)', 'service_role', 'none', 'the grant is the gate', 'record_paystack_state'),
  ('record_paystack_state(text, integer, boolean, boolean, text, text[], text)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (paystack-sync.ts)'),
  ('private.paystack_sync_requested()', 'service_role', 'none', 'the grant is the gate', 'paystack_sync_requested'),
  ('paystack_sync_requested()', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, paystack and reconcile)'),
  ('private.paystack_sync_done(uuid, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'paystack_sync_done'),
  ('paystack_sync_done(uuid, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs, paystack and reconcile)'),
  ('private.paystack_sweep_due()', 'service_role', 'none', 'the grant is the gate', 'kick_payment_jobs'),
  ('private.paystack_sync_trigger()', 'trigger', 'none', 'the grant is the gate', 'triggers on school_deals, school_payment_settings, schools, school_profiles, school_members, profiles'),
  ('recorded_settlements(text[])', 'service_role', 'none', 'the grant is the gate', 'Edge Function payments (/jobs)'),
  ('private.prune_job_history(interval)', 'service_role', 'none', 'the grant is the gate', 'pg_cron prune-job-history'),
  ('claim_notification_emails(integer)', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('claim_outbound_emails(integer)', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('private.claim_outbound_emails(integer)', 'service_role', 'none', 'the grant is the gate', 'claim_outbound_emails'),
  ('ack_outbound_email(bigint, uuid, text)', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('private.ack_outbound_email(bigint, uuid, text)', 'service_role', 'none', 'the grant is the gate', 'ack_outbound_email'),
  ('private.post_email_function()', 'service_role', 'none', 'the grant is the gate', 'kick_notification_emails, queue_email'),
  ('private.queue_email(text, text, jsonb, uuid, text)', 'service_role', 'none', 'callers are guarded', 'the functions that make a change worth an email'),
  ('private.email_student_invite(uuid)', 'service_role', 'none', 'callers are guarded', 'school_add_student, school_resend_student_invite'),
  ('private.email_member_invite(uuid, jsonb)', 'service_role', 'none', 'callers are guarded', 'school_add_admin, school_resend_member_invite, admin_create_school, admin_hand_over_school'),
  ('private.email_deal_notice(uuid, text, boolean)', 'service_role', 'none', 'callers are guarded', 'admin_create_school, admin_hand_over_school, admin_set_school_deal, set_live_deal'),
  ('private.email_bank_change(uuid, text, text, text)', 'service_role', 'none', 'callers are guarded', 'school_request_bank, admin_set_school_payments'),
  ('private.claim_notification_emails(integer)', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('ack_notification_email(bigint, uuid, text)', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('private.ack_notification_email(bigint, uuid, text)', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[])', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[])', 'service_role', 'none', 'the grant is the gate', 'Edge Function notification-emails'),
  ('private.push_ready(uuid)', 'service_role', 'none', 'the grant is the gate', 'private.notify'),
  ('stop_notification_email(uuid, text)', 'service_role', 'none', 'the grant is the gate', '/account/notifications/stop (server, after the token)'),
  ('private.stop_notification_email(uuid, text)', 'service_role', 'none', 'the grant is the gate', '/account/notifications/stop (server)'),
  ('private.notify_daily(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'pg_cron notify-daily'),
  ('private.notify_follow_ups(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'pg_cron notify-follow-ups'),
  ('private.notify_weekly(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'pg_cron notify-weekly'),
  ('private.board_level_free(text)', 'service_role', 'none', 'the grant is the gate', 'notify_follow_ups'),
  ('private.follow_up_kinds()', 'service_role', 'none', 'the grant is the gate', 'notify_follow_ups'),
  ('private.come_back_step(integer)', 'service_role', 'none', 'the grant is the gate', 'notify_follow_ups'),
  ('private.follow_up_recent(uuid, timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'notify_follow_ups'),
  ('private.follow_up_learner(uuid)', 'service_role', 'none', 'the grant is the gate', 'notify_follow_ups'),
  ('private.has_running_pass(uuid)', 'service_role', 'none', 'the grant is the gate', 'notify_follow_ups'),
  ('private.nudge_kinds()', 'service_role', 'none', 'the grant is the gate', 'notify_nudges, notify_week_recap'),
  ('private.refresh_board_standings(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'notify_nudges'),
  ('private.send_nudges(date, jsonb)', 'service_role', 'none', 'the grant is the gate', 'notify_nudges, notify_week_recap'),
  ('private.notify_nudges(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'pg_cron notify-nudges'),
  ('private.record_nudge_outcomes(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'notify_nudges'),
  ('private.notify_week_recap(timestamp with time zone)', 'service_role', 'none', 'the grant is the gate', 'notify_weekly'),
  ('private.prune_notifications(timestamp with time zone, integer)', 'service_role', 'none', 'the grant is the gate', 'pg_cron prune-notifications'),
  ('school_class_overview(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'overview, console (session)'),
  ('private.school_class_overview(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'overview, console (session)'),
  ('school_theory_overview(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'theory page, console (session)'),
  ('private.school_theory_overview(uuid, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'theory page, console (session)'),
  ('school_theory_lesson(uuid, text, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'theory page, console (session)'),
  ('private.school_theory_lesson(uuid, text, uuid)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'theory page, console (session)'),
  ('school_enrolment_weeks(uuid, uuid, integer)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'overview (session)'),
  ('private.school_enrolment_weeks(uuid, uuid, integer)', 'authenticated', 'school', 'is_school_member or is_staff; every branch of the school', 'overview (session)'),
  ('school_revenue_months(uuid, integer)', 'authenticated', 'school', 'is_school_owner or is_staff; admins refused', 'overview, console (session)'),
  ('private.school_revenue_months(uuid, integer)', 'authenticated', 'school', 'is_school_owner or is_staff; admins refused', 'overview, console (session)'),
  ('school_branch_compare(uuid, text)', 'authenticated', 'school', 'is_school_member or is_staff; money only is_school_owner or is_staff', 'Branches page, console (session)'),
  ('private.school_branch_compare(uuid, text)', 'authenticated', 'school', 'is_school_member or is_staff; money only is_school_owner or is_staff', 'Branches page, console (session)'),
  ('school_report(uuid, date)', 'authenticated', 'school', 'is_school_member or is_staff; money only is_school_owner or is_staff', 'Reports page and CSV, console (session)'),
  ('private.school_report(uuid, date)', 'authenticated', 'school', 'is_school_member or is_staff; money only is_school_owner or is_staff', 'Reports page and CSV, console (session)'),
  -- Learners
  ('learner_accept_school_link(uuid)', 'authenticated', 'self', 'the link is the caller''s (account or confirmed email)', 'web (learner session)'),
  ('private.learner_accept_school_link(uuid)', 'authenticated', 'self', 'the link is the caller''s (account or confirmed email)', 'web (learner session)'),
  ('learner_decline_school_link(uuid)', 'authenticated', 'self', 'the link is the caller''s (account or confirmed email)', 'web (learner session)'),
  ('private.learner_decline_school_link(uuid)', 'authenticated', 'self', 'the link is the caller''s (account or confirmed email)', 'web (learner session)'),
  ('my_school_invites()', 'authenticated', 'self', 'the caller''s confirmed email', 'account menu (learner session)'),
  ('private.my_school_invites()', 'authenticated', 'self', 'the caller''s confirmed email', 'account menu (learner session)'),
  ('learner_leave_school(uuid)', 'authenticated', 'self', 'link.user_id = auth.uid()', 'account menu (learner session)'),
  ('private.learner_leave_school(uuid)', 'authenticated', 'self', 'link.user_id = auth.uid()', 'account menu (learner session)'),
  ('school_add_students(uuid, text[])', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin)', 'school dashboard (session)'),
  ('private.school_add_students(uuid, text[])', 'authenticated', 'school', 'private.can_manage_branch (owner or branch admin)', 'school dashboard (session)'),
  ('school_leave_as_admin(uuid)', 'authenticated', 'self', 'the caller''s own admin place', 'school dashboard (session)'),
  ('private.school_leave_as_admin(uuid)', 'authenticated', 'self', 'the caller''s own admin place', 'school dashboard (session)'),
  ('private.my_confirmed_email()', 'service_role', 'none', '', 'called by learner link functions, my_entitlement, my_pass_offers, free_pass_for_me, accept_free_pass'),
  -- The ledger (owner, 2026-11-28).
  ('admin_post_adjustment(uuid, date, text, jsonb)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.admin_post_adjustment(uuid, date, text, jsonb)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('admin_record_payout(uuid, text, text, date, numeric, text[])', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.admin_record_payout(uuid, text, text, date, numeric, text[])', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('admin_older_payouts_due()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('private.admin_older_payouts_due()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console (session)'),
  ('admin_reverse_entry(uuid, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.admin_reverse_entry(uuid, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('admin_close_period(date, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.admin_close_period(date, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('admin_reopen_period(date, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.admin_reopen_period(date, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('admin_refund_reference(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('private.admin_refund_reference(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console (session)'),
  ('ledger_trial_balance(uuid, date)', 'authenticated', 'public', 'security invoker: row level security picks the book', 'DriveRush console, school dashboard (session)'),
  ('ledger_monthly(uuid, date, date)', 'authenticated', 'public', 'security invoker: row level security picks the book', 'DriveRush console, school dashboard (session)'),
  ('school_statement(uuid, text)', 'authenticated', 'public', 'security invoker: row level security picks the book; school_earnings checks the school', 'school dashboard (session)'),
  ('finance_overview(text)', 'authenticated', 'public', 'security invoker: row level security keeps DriveRush''s book and the payouts to staff', 'DriveRush console (session)'),
  ('money_now(uuid)', 'authenticated', 'public', 'security invoker: row level security picks the book', 'school dashboard (session), DriveRush console (session)'),
  ('school_earnings_totals(uuid)', 'authenticated', 'school', 'through school_earnings: is_school_member or is_staff', 'school dashboard (session), console (session)'),
  ('private.owns_ledger_book(uuid)', 'authenticated', 'public', 'answers for the caller', 'RLS policy on ledger_accounts'),
  ('private.ledger_recognise(date)', 'service_role', 'none', '', 'pg_cron ledger-recognise, ledger_post_refund'),
  ('ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb)', 'service_role', 'none', '', 'Edge Function payments (/jobs)'),
  ('private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb)', 'service_role', 'none', '', 'ledger_record_settlement'),
  ('private.ledger_seed_chart(uuid, boolean)', 'service_role', 'none', '', 'called by ledger_platform_book, ledger_school_book'),
  ('private.ledger_platform_book()', 'service_role', 'none', '', 'called by the ledger postings'),
  ('private.ledger_school_book(uuid)', 'service_role', 'none', '', 'called by the ledger postings'),
  ('private.nairobi_date(timestamp with time zone)', 'service_role', 'none', '', 'called by the ledger'),
  ('private.ledger_period_open(date)', 'service_role', 'none', '', 'called by post_entry, ledger_entry_date'),
  ('private.ledger_entry_date(timestamp with time zone)', 'service_role', 'none', '', 'called by the ledger postings'),
  ('private.post_entry(uuid, date, journal_kind, text, text, uuid, text, jsonb, uuid, uuid)', 'service_role', 'none', '', 'the one way into the ledger: postings and su writes'),
  ('private.ledger_post_sale(uuid)', 'service_role', 'none', '', 'called by ledger_on_payment'),
  ('private.ledger_open_schedule(uuid)', 'service_role', 'none', '', 'called by ledger_on_subscription'),
  ('private.ledger_post_refund(uuid)', 'service_role', 'none', '', 'called by ledger_on_payment'),
  ('private.ledger_check_balanced()', 'trigger', 'none', '', 'constraint triggers on journal_entries, journal_lines'),
  ('private.ledger_immutable()', 'trigger', 'none', '', 'triggers on journal_entries, journal_lines, ledger_books'),
  ('private.ledger_on_payment()', 'trigger', 'none', '', 'trigger on payments'),
  ('private.ledger_on_subscription()', 'trigger', 'none', '', 'trigger on learner_subscriptions'),
  ('my_entitlement()', 'authenticated', 'self', 'answers for auth.uid() only', 'web (learner session)'),
  ('private.my_entitlement()', 'authenticated', 'self', 'answers for auth.uid() only', 'web (learner session)'),
  ('start_pass_checkout(text, text, uuid, uuid)', 'authenticated', 'self', 'writes a payment for auth.uid() only; the invite must be theirs', '/pass action (server, learner session)'),
  ('private.start_pass_checkout(text, text, uuid, uuid)', 'authenticated', 'self', 'writes a payment for auth.uid() only; the invite must be theirs', '/pass action (server, learner session)'),
  ('my_tracks()', 'authenticated', 'self', 'answers for auth.uid() only', 'account menu, /pass (learner session)'),
  ('private.my_tracks()', 'authenticated', 'self', 'answers for auth.uid() only', 'account menu, /pass (learner session)'),
  ('choose_track(uuid)', 'authenticated', 'self', 'the track''s user_id is auth.uid()', '/api/me/tracks (learner session)'),
  ('private.choose_track(uuid)', 'authenticated', 'self', 'the track''s user_id is auth.uid()', '/api/me/tracks (learner session)'),
  ('private.can_write_progress(uuid, text)', 'authenticated', 'self', 'answers for auth.uid()''s own tracks only', 'RLS policies on learner_progress'),
  ('private.track_stores()', 'service_role', 'none', '', 'called by can_write_progress, copy_track_progress, school_student_progress'),
  ('private.ensure_own_track(uuid)', 'service_role', 'none', '', 'called by handle_new_user, settle_payment, add_free_time'),
  ('private.chosen_track_id(uuid)', 'service_role', 'none', '', 'called by my_entitlement, my_tracks, settle_payment'),
  ('private.track_running(uuid)', 'service_role', 'none', '', 'called by can_write_progress, my_tracks, my_entitlement, school_student_progress, admin_list_schools'),
  ('private.track_pass_ends_at(uuid)', 'service_role', 'none', '', 'called by my_tracks, my_entitlement, my_pass_offers, school_student_progress'),
  ('private.past_after()', 'service_role', 'none', '', 'a constant: how long a student stays current after the end'),
  ('private.link_is_current(student_link_status, timestamp with time zone, timestamp with time zone, timestamp with time zone)', 'service_role', 'none', '', 'pure: current or past (the lifecycle tests)'),
  ('private.refresh_link_pass_end(uuid, uuid)', 'service_role', 'none', '', 'called by on_subscription_link_pass_end'),
  ('private.on_subscription_link_pass_end()', 'trigger', 'none', '', 'trigger on learner_subscriptions'),
  ('private.on_link_active_pass_end()', 'trigger', 'none', '', 'trigger on school_student_links'),
  ('private.copy_track_progress(uuid, uuid)', 'service_role', 'none', '', 'called by settle_payment'),
  ('private.catalog_sync(jsonb)', 'service_role', 'none', '', 'the *_catalog.sql migrations, the full seed'),
  ('private.progress_limits()', 'service_role', 'none', '', 'progress functions'),
  ('private.track_running_at(uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by ingest_learner_events'),
  ('private.nairobi_day(timestamp with time zone)', 'service_role', 'none', '', 'progress functions'),
  ('private.live_streak(integer, date, timestamp with time zone)', 'service_role', 'none', '', 'progress reads'),
  ('private.resolve_levels(text)', 'service_role', 'none', '', 'called by apply_learner_event, merge_progress_blob, ingest'),
  ('private.add_activity(uuid, uuid, timestamp with time zone, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer)', 'service_role', 'none', '', 'called by apply_learner_event'),
  ('private.track_theory_state(uuid)', 'service_role', 'none', '', 'called by refresh_track_summary'),
  ('private.refresh_theory_progress(uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by refresh_track_summary'),
  ('private.add_lesson_attempt(uuid, uuid, text, uuid, timestamp with time zone, boolean, smallint, smallint, integer, integer, integer)', 'service_role', 'none', '', 'called by apply_learner_event'),
  ('my_theory_progress()', 'authenticated', 'self', 'answers for auth.uid() own track only', 'web (learner session)'),
  ('private.my_theory_progress()', 'authenticated', 'self', 'answers for auth.uid() own track only', 'web (learner session)'),
  ('private.apply_learner_event(learner_events)', 'service_role', 'none', '', 'called by ingest_learner_events, catalog_sync'),
  ('private.track_course_state(uuid, text)', 'service_role', 'none', '', 'called by refresh_track_summary'),
  ('private.refresh_track_summary(uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by ingest, merge_progress_blob, nightly job'),
  ('private.school_progress_rows(uuid, uuid, timestamp with time zone, text, uuid)', 'service_role', 'none', '', 'called by the school progress reads'),
  ('private.broadcast_progress_saved()', 'trigger', 'none', '', 'trigger on learner_progress'),
  ('private.track_figures(uuid, uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by admin_learner_detail'),
  ('private.progress_nightly(timestamp with time zone, integer)', 'service_role', 'none', '', 'pg_cron progress-nightly'),
  ('admin_list_learners(text, uuid, text, text, text, text, integer, integer)', 'authenticated', 'admin', 'private.is_staff', 'console Learners (session)'),
  ('private.admin_list_learners(text, uuid, text, text, text, text, integer, integer)', 'authenticated', 'admin', 'private.is_staff', 'console Learners (session)'),
  ('admin_learner_detail(uuid)', 'authenticated', 'admin', 'private.is_staff', 'console learner page (session)'),
  ('private.admin_learner_detail(uuid)', 'authenticated', 'admin', 'private.is_staff', 'console learner page (session)'),
  ('admin_learning_metrics(integer)', 'authenticated', 'admin', 'private.is_staff', 'console Insights (session)'),
  ('private.admin_learning_metrics(integer)', 'authenticated', 'admin', 'private.is_staff', 'console Insights (session)'),
  ('admin_conversion(integer)', 'authenticated', 'admin', 'private.is_staff', 'console Growth and overview (session)'),
  ('private.admin_conversion(integer)', 'authenticated', 'admin', 'private.is_staff', 'console Growth and overview (session)'),
  ('admin_revenue_months(integer)', 'authenticated', 'admin', 'private.is_staff', 'console Growth (session)'),
  ('private.admin_revenue_months(integer)', 'authenticated', 'admin', 'private.is_staff', 'console Growth (session)'),
  ('private.track_detail(uuid, uuid, timestamp with time zone, timestamp with time zone)', 'service_role', 'none', '', 'called by school_student_detail, console learner page'),
  ('private.theory_detail(uuid)', 'service_role', 'none', '', 'called by track_detail, school_student_detail'),
  ('private.json_num_in(jsonb, text, numeric, numeric)', 'service_role', 'none', '', 'called by valid_event_payload, merge_progress_blob'),
  ('private.valid_event_payload(learner_event_kind, jsonb)', 'service_role', 'none', '', 'called by ingest_learner_events'),
  ('private.ingest_learner_events(uuid, timestamp with time zone, jsonb, timestamp with time zone, boolean)', 'service_role', 'none', '', 'called by record_learner_events; seeds; tests'),
  ('record_learner_events(timestamp with time zone, jsonb)', 'authenticated', 'self', 'stores the events as auth.uid()''s; another user field is rejected', 'the phone''s outbox (learner session)'),
  ('private.record_learner_events(timestamp with time zone, jsonb)', 'authenticated', 'self', 'stores the events as auth.uid()''s; another user field is rejected', 'the phone''s outbox (learner session)'),
  ('private.merge_progress_blob()', 'trigger', 'none', '', 'trigger on learner_progress'),
  ('private.backfill_progress_tables()', 'service_role', 'none', '', 'once, on a hosted database'),
  ('my_pass_offers()', 'authenticated', 'self', 'answers for auth.uid() only', '/pass (server, learner session)'),
  ('private.my_pass_offers()', 'authenticated', 'self', 'answers for auth.uid() only', '/pass (server, learner session)'),
  ('pass_school_by_code(text)', 'authenticated', 'public', 'a school''s public price and branch names only', '/pass (server, learner session)'),
  ('private.pass_school_by_code(text)', 'authenticated', 'public', 'a school''s public price and branch names only', '/pass (server, learner session)'),
  ('pass_school_search(text)', 'authenticated', 'public', 'paying schools'' names, codes, towns and logos only', '/api/pass-schools (server, learner session)'),
  ('private.pass_school_search(text)', 'authenticated', 'public', 'paying schools'' names, codes, towns and logos only', '/api/pass-schools (server, learner session)'),
  -- Anyone, guests included
  ('active_promos()', 'anon', 'public', 'promotions shown now only (active, inside dates, nothing archived); never the deal or contacts', 'web root loader, /api/promos (server)'),
  ('private.active_promos()', 'anon', 'public', 'promotions shown now only (active, inside dates, nothing archived); never the deal or contacts', 'web root loader, /api/promos (server)'),
  ('board_schools()', 'anon', 'public', 'public schools'' (active and made ready) profile and live livery only', 'web root loader, /api/board-schools (server)'),
  ('private.board_schools()', 'anon', 'public', 'public schools'' (active and made ready) profile and live livery only', 'web root loader, /api/board-schools (server)'),
  -- Row level security helpers (answer for the caller)
  ('private.is_staff()', 'authenticated', 'public', 'answers for the caller', 'RLS policies; admin_* functions'),
  ('private.is_su()', 'authenticated', 'public', 'answers for the caller', 'RLS policies; grant_platform_role, revoke_platform_role'),
  ('private.is_school_owner(uuid)', 'authenticated', 'public', 'answers for the caller', 'RLS policies; school_* functions'),
  ('private.is_school_member(uuid)', 'authenticated', 'public', 'answers for the caller', 'RLS policies; school_student_progress'),
  ('private.my_school_ids()', 'authenticated', 'public', 'answers for the caller (the schools they run)', 'RLS policies (school_student_links)'),
  ('private.my_owned_school_ids()', 'authenticated', 'public', 'answers for the caller (the schools they own)', 'RLS policies (school_audit_events)'),
  -- A person's schools and the invites they accept (owner, 2026-11-30)
  ('my_schools()', 'authenticated', 'self', 'the caller''s own memberships', 'school switcher, account menu, /school (session)'),
  ('private.my_schools()', 'authenticated', 'self', 'the caller''s own memberships', 'school switcher, account menu, /school (session)'),
  ('my_member_invites()', 'authenticated', 'self', 'invites for the caller''s confirmed email', '/school, switcher (session)'),
  ('private.my_member_invites()', 'authenticated', 'self', 'invites for the caller''s confirmed email', '/school, switcher (session)'),
  ('school_accept_member_invite(uuid)', 'authenticated', 'self', 'the invite''s email is the caller''s confirmed email', '/school (session)'),
  ('private.school_accept_member_invite(uuid)', 'authenticated', 'self', 'the invite''s email is the caller''s confirmed email', '/school (session)'),
  ('school_decline_member_invite(uuid)', 'authenticated', 'self', 'the invite''s email is the caller''s confirmed email', '/school (session)'),
  ('private.school_decline_member_invite(uuid)', 'authenticated', 'self', 'the invite''s email is the caller''s confirmed email', '/school (session)'),
  ('private.can_see_branch(uuid)', 'service_role', 'none', 'the grant is the gate', 'can_manage_branch'),
  ('private.has_school_link(uuid)', 'authenticated', 'public', 'answers for the caller', 'RLS policies (schools, school_branches)'),
  ('private.is_active_school(uuid)', 'anon', 'public', 'a public fact (is the school public: active and made ready); returns no row', 'RLS policies (school_profiles, school_liveries)'),
  -- Supabase Auth
  ('custom_access_token_hook(jsonb)', 'auth_hook', 'none', '', 'Supabase Auth (access token hook)'),
  -- Internal
  ('private.activate_link(uuid, uuid)', 'service_role', 'none', '', 'called by learner_accept_school_link, settle_payment'),
  ('private.assert_admin_room(uuid)', 'service_role', 'none', '', 'called by enforce_member_admin_limit, enforce_invite_admin_limit'),
  ('private.assert_school_branches(uuid, uuid[])', 'service_role', 'none', '', 'called by school_add_admin, school_set_admin_branches'),
  ('private.can_manage_branch(uuid)', 'service_role', 'none', '', 'called by the school student functions'),
  ('private.can_manage_school(uuid)', 'service_role', 'none', '', 'called by the school branch and admin functions'),
  ('private.nairobi_day_start(timestamp with time zone)', 'service_role', 'none', '', 'called by school_add_student'),
  ('private.student_invite_daily_cap()', 'service_role', 'none', '', 'called by school_add_student'),
  ('private.checkout_hourly_cap()', 'service_role', 'none', '', 'called by start_pass_checkout'),
  ('private.owns_open_school(uuid)', 'service_role', 'none', '', 'called by can_manage_school, school_set_pass_price'),
  ('private.confirmed_user_id(citext)', 'service_role', 'none', '', 'called by school_add_student, school_add_admin, set_school_owner'),
  ('private.end_link(uuid, link_end_reason)', 'service_role', 'none', '', 'called by school_release_student, learner_accept_school_link, settle_payment'),
  ('private.has_platform_role(app_role[])', 'service_role', 'none', '', 'called by is_staff, is_su'),
  ('private.is_local_stack()', 'service_role', 'none', '', 'the local seed'),
  ('settle_payment(text, integer, numeric, jsonb)', 'service_role', 'none', '', '/api/webhooks/paystack, /pass/done (server, service role); the seed'),
  ('fail_payment(text, jsonb)', 'service_role', 'none', '', '/api/webhooks/paystack, /pass/done (server, service role)'),
  ('refund_payment(text, jsonb)', 'service_role', 'none', '', '/api/webhooks/paystack (server, service role)'),
  ('private.settle_payment(text, integer, numeric, jsonb)', 'service_role', 'none', '', '/webhooks/paystack, /pass/done (server, after verifying with Paystack); the seed'),
  ('private.fail_payment(text, jsonb)', 'service_role', 'none', '', '/webhooks/paystack, /pass/done (server)'),
  ('private.refund_payment(text, jsonb)', 'service_role', 'none', '', '/webhooks/paystack (server)'),
  ('private.set_school_owner(uuid, citext, uuid, boolean)', 'service_role', 'none', '', 'called by admin_create_school, admin_hand_over_school'),
  ('private.accept_member_invites(uuid, uuid)', 'service_role', 'none', '', 'called by school_accept_member_invite'),
  ('private.broadcast_school_change()', 'trigger', 'none', '', 'trigger on payments, school_student_links, school_members, school_member_invites, school_payment_settings, school_deals'),
  ('private.invite_resend(timestamp with time zone, integer)', 'service_role', 'none', '', 'called by school_add_student, school_add_admin, school_resend_student_invite, school_resend_member_invite, admin_resend_free_pass'),
  ('private.step_down_owner(uuid, uuid, boolean)', 'service_role', 'none', '', 'called by accept_member_invites (an owner invite)'),
  ('private.school_min_price(uuid)', 'service_role', 'none', '', 'called by school_pass_info, school_set_pass_price, school_request_bank, admin_set_school_payments, start_pass_checkout'),
  ('private.current_deal(uuid)', 'service_role', 'none', '', 'called by deal_percent'),
  ('private.school_takes_payments(uuid)', 'service_role', 'none', '', 'called by assert_school_takes_students'),
  ('private.school_deal_accepted(uuid)', 'service_role', 'none', '', 'called by assert_school_takes_students, start_pass_checkout, pass_school_search, school_pass_info'),
  ('private.assert_school_takes_students(uuid)', 'service_role', 'none', '', 'called by school_add_student, school_add_students, school_resend_student_invite, school_enrol_self_joined'),
  ('private.self_enrol_fee()', 'service_role', 'none', '', 'called by self_enrol_fee_for, self_enrol_cover'),
  ('private.self_enrol_cover()', 'service_role', 'none', '', 'called by start_pass_checkout'),
  ('private.self_enrol_fee_for(uuid, uuid, citext)', 'service_role', 'none', '', 'called by start_pass_checkout, pass_school_by_code, my_pass_offers'),
  ('private.deal_percent(uuid)', 'service_role', 'none', '', 'called by deal_cut_kes, school_pass_info, pass_school_by_code, my_pass_offers, start_pass_checkout, set_school_deal, admin_conversion, su_unit_economics_breakdown, paystack_school_details'),
  ('private.deal_cut_kes(uuid, integer)', 'service_role', 'none', '', 'called by start_pass_checkout, school_pass_info, the seed''s history'),
  ('private.percent_of(integer, integer)', 'service_role', 'none', '', 'called by deal_cut_kes'),
  ('private.set_school_deal(uuid, integer, date, integer, text)', 'service_role', 'none', '', 'called by admin_set_school_deal, admin_create_school'),
  ('school_set_live(uuid, boolean)', 'authenticated', 'school', 'private.is_school_owner', 'school dashboard Live classes page (session)'),
  ('private.school_set_live(uuid, boolean)', 'authenticated', 'school', 'private.is_school_owner', 'school dashboard Live classes page (session)'),
  ('admin_set_school_live(uuid, integer, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments tab (session)'),
  ('private.admin_set_school_live(uuid, integer, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments tab (session)'),
  ('school_live_status(uuid)', 'authenticated', 'school', 'is_school_member or is_staff; percentages to owner and staff', 'school dashboard Live classes page, console Payments tab (session)'),
  ('private.school_live_status(uuid)', 'authenticated', 'school', 'is_school_member or is_staff; percentages to owner and staff', 'school dashboard Live classes page, console Payments tab (session)'),
  ('live_settings_read()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Live classes page (session)'),
  ('private.live_settings_read()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Live classes page (session)'),
  ('admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Live classes page (session)'),
  ('private.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Live classes page (session)'),
  ('admin_live_schools()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Live classes page (session)'),
  ('private.admin_live_schools()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Live classes page (session)'),
  ('private.live_settings()', 'service_role', 'none', '', 'called by the live functions'),
  ('private.live_percent(uuid)', 'service_role', 'none', '', 'called by live_cut_kes, school_live_on, live_allowance, start_pass_checkout, paystack_school_details, set_school_deal, set_live_deal, school_pass_info'),
  ('private.live_cut_kes(uuid, integer)', 'service_role', 'none', '', 'called by start_pass_checkout, school_pass_info'),
  ('private.school_live_on(uuid)', 'service_role', 'none', '', 'called by live_allowance'),
  ('private.live_since(uuid)', 'service_role', 'none', '', 'called by live_allowance, school_live_status'),
  ('private.live_week_start(timestamp with time zone)', 'service_role', 'none', '', 'called by live_allowance'),
  ('private.live_hours(numeric, integer, numeric, numeric, integer, numeric)', 'service_role', 'none', '', 'called by live_allowance; the parity test'),
  ('private.live_allowance(uuid, date)', 'service_role', 'none', '', 'called by school_live_status, admin_live_schools'),
  ('private.live_blocked(uuid, integer, boolean)', 'service_role', 'none', '', 'called by set_live_deal, school_live_status'),
  ('private.set_live_deal(uuid, integer, boolean, text)', 'service_role', 'none', '', 'called by school_set_live, admin_set_school_live'),
  ('private.live_lock_days()', 'service_role', 'none', '', 'called by live_locked_until; the parity test'),
  ('private.live_locked_until(uuid)', 'service_role', 'none', '', 'called by set_live_deal, school_live_status'),
  ('private.bank_rules()', 'service_role', 'none', '', 'called by bank_rules_of, admin_allow_bank_change; the parity test'),
  ('private.on_bank_live()', 'trigger', 'none', '', 'trigger on school_payment_settings'),
  ('private.bank_rules_of(uuid)', 'service_role', 'none', '', 'called by bank_send_blocked, school_bank_rules'),
  ('private.bank_send_blocked(uuid)', 'service_role', 'none', '', 'called by school_bank_send_blocked, school_request_bank'),
  ('school_bank_send_blocked(uuid)', 'service_role', 'none', '', 'Edge Function payments (/bank-request), before Paystack makes a subaccount'),
  ('school_bank_rules(uuid)', 'authenticated', 'school', 'is_school_member or is_staff', 'school dashboard Passes tab, console Payments tab (session)'),
  ('private.school_bank_rules(uuid)', 'authenticated', 'school', 'is_school_member or is_staff', 'school dashboard Passes tab, console Payments tab (session)'),
  ('admin_allow_bank_change(uuid, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments tab (session)'),
  ('private.admin_allow_bank_change(uuid, text)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments tab (session)'),
  ('admin_subaccounts_to_verify()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments page (session)'),
  ('private.admin_subaccounts_to_verify()', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console Payments page (session)'),
  ('private.school_deals_append_only()', 'trigger', 'none', '', 'trigger on school_deals'),
  ('private.new_pass_code(text)', 'service_role', 'none', '', 'called by school_request_bank'),
  ('school_request_bank(uuid, uuid, text, text, text)', 'service_role', 'none', '', 'bank form (server, after the owner gate; the body checks p_actor owns the school)'),
  ('private.school_request_bank(uuid, uuid, text, text, text)', 'service_role', 'none', '', 'called by school_request_bank'),
  ('private.signed_in_for_staff()', 'service_role', 'none', '', 'called by has_platform_role'),
  ('school_set_logo(uuid, text, jsonb, uuid)', 'service_role', 'none', '', 'logo upload (server, after the owner gate); the seed'),
  ('private.school_set_logo(uuid, text, jsonb, uuid)', 'service_role', 'none', '', 'called by school_set_logo'),
  ('private.board_school_json(schools, school_liveries)', 'service_role', 'none', '', 'called by board_schools, admin_livery_draft_get'),
  ('private.school_has_public_page(uuid)', 'service_role', 'none', '', 'called by board_schools'),
  ('private.kenya_today()', 'service_role', 'none', '', 'called by board_school_json, admin_end_sponsorship'),
  ('private.valid_branch_hours(jsonb)', 'service_role', 'none', '', 'CHECK on school_branches'),
  ('private.valid_hex_colour(text)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on school_profiles, school_liveries (staff write liveries directly)'),
  ('private.is_livery_path(text)', 'authenticated', 'public', 'a pure check of its argument; reads no table', 'storage policies on school-media (staff write livery files)'),
  ('private.valid_media_path(text, uuid)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on school_profiles, school_liveries (staff write liveries directly)'),
  ('private.valid_media_paths(jsonb, uuid)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on school_liveries (staff write liveries directly)'),
  ('private.valid_media_ref(jsonb, uuid)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on school_profiles, school_liveries (staff write liveries directly)'),
  ('private.valid_paint(jsonb, uuid)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on school_liveries (staff write liveries directly)'),
  ('private.valid_socials(jsonb)', 'service_role', 'none', '', 'CHECK on school_profiles'),
  ('private.valid_promo_path(text, uuid, text)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on promos (staff write promos directly)'),
  ('private.valid_promo_ref(jsonb, uuid, text)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on promos (staff write promos directly)'),
  ('private.valid_promo_media(jsonb, uuid)', 'authenticated', 'public', 'a pure check of its arguments; reads no table', 'CHECK on promos (staff write promos directly)'),
  ('private.is_promo_path(text)', 'authenticated', 'public', 'a pure check of its argument; reads no table', 'storage policies on promo-media (staff write promotion files)'),
  ('private.promo_livery_cap()', 'service_role', 'none', '', 'called by promos_before_write'),
  ('private.promo_slot_media(promo_slot)', 'service_role', 'none', '', 'called by promo_ready, active_promos'),
  ('private.promo_ref_out(jsonb, text)', 'service_role', 'none', '', 'called by promo_media_out'),
  ('private.promo_media_out(promos)', 'service_role', 'none', '', 'called by active_promos, promo_ready'),
  ('private.promo_ready(promos)', 'service_role', 'none', '', 'called by promos_before_write'),
  ('private.promo_row_changes(jsonb, jsonb)', 'service_role', 'none', '', 'called by audit_promo_change, audit_advertiser_change'),
  -- Points and leaderboards (owner, 2026-12-03)
  ('private.points_week(timestamp with time zone)', 'service_role', 'none', '', 'points and leaderboard functions'),
  ('private.points_week_start(date)', 'service_role', 'none', '', 'called by raise_points'),
  ('private.score_points(text, numeric)', 'service_role', 'none', '', 'called by apply_learner_event, refresh_learner_points'),
  ('private.raise_points(uuid, text, text, integer, timestamp with time zone, timestamp with time zone)', 'service_role', 'none', '', 'called by apply_learner_event, refresh_learner_points'),
  ('private.refresh_learner_points(uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by refresh_track_summary'),
  ('private.can_read_school_board(uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by leaderboard, my_leaderboard_rank'),
  ('private.on_school_board(uuid, uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by leaderboard, leaderboard_standing'),
  ('private.leaderboard_standing(uuid, text, text, uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by my_leaderboard_rank, profile_by_username'),
  ('private.leaderboard_school(uuid, uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by leaderboard, my_leaderboard_school'),
  ('leaderboard(text, text, uuid, integer)', 'authenticated', 'public', 'no ids; private learners masked; a school''s board private.can_read_school_board', '/leaderboard, school overview, /api/leaderboard'),
  ('private.leaderboard(text, text, uuid, integer)', 'authenticated', 'public', 'no ids; private learners masked; a school''s board private.can_read_school_board', '/leaderboard, school overview, /api/leaderboard'),
  ('my_leaderboard_rank(text, text, uuid)', 'authenticated', 'self', 'answers for auth.uid(); a school''s board private.can_read_school_board', '/leaderboard, /api/me/leaderboard-rank'),
  ('private.my_leaderboard_rank(text, text, uuid)', 'authenticated', 'self', 'answers for auth.uid(); a school''s board private.can_read_school_board', '/leaderboard, /api/me/leaderboard-rank'),
  ('my_leaderboard_school()', 'authenticated', 'self', 'answers for auth.uid()', '/leaderboard'),
  ('private.my_leaderboard_school()', 'authenticated', 'self', 'answers for auth.uid()', '/leaderboard'),
  -- Profiles, usernames and privacy (owner, 2026-12-04)
  ('private.reserved_usernames()', 'service_role', 'none', '', 'called by username_problem'),
  ('private.username_problem(text)', 'service_role', 'none', '', 'called by valid_username, username_available, write_my_profile'),
  ('private.valid_username(text)', 'service_role', 'none', '', 'CHECK on profiles.username (written only by owner-rights functions)'),
  ('private.valid_full_name(text)', 'service_role', 'none', '', 'called by write_my_profile'),
  ('private.mask_username(text)', 'service_role', 'none', '', 'called by leaderboard, profile_by_username, shown_username'),
  ('private.mask_name(text)', 'service_role', 'none', '', 'tests; any page that shows a private name'),
  ('private.shown_username(text, boolean)', 'service_role', 'none', '', 'called by claim_referral, my_referrals, reward_referral'),
  ('private.can_see_learner(uuid, timestamp with time zone)', 'service_role', 'none', '', 'called by profile_by_username'),
  ('private.write_my_profile(text, text, boolean, boolean)', 'service_role', 'none', '', 'called by complete_onboarding, update_my_profile'),
  ('my_profile()', 'authenticated', 'self', 'answers for auth.uid()', 'the gate (every product page), /welcome, /account/settings'),
  ('private.my_profile()', 'authenticated', 'self', 'answers for auth.uid()', 'the gate (every product page), /welcome, /account/settings'),
  ('username_available(text)', 'authenticated', 'public', 'says only whether a name is free', '/api/username-available'),
  ('private.username_available(text)', 'authenticated', 'public', 'says only whether a name is free', '/api/username-available'),
  ('complete_onboarding(text, text, boolean)', 'authenticated', 'self', 'changes auth.uid()''s own profile only, once', '/welcome'),
  ('private.complete_onboarding(text, text, boolean)', 'authenticated', 'self', 'changes auth.uid()''s own profile only, once', '/welcome'),
  ('update_my_profile(text, text, boolean)', 'authenticated', 'self', 'changes auth.uid()''s own profile only', '/account/settings'),
  ('private.update_my_profile(text, text, boolean)', 'authenticated', 'self', 'changes auth.uid()''s own profile only', '/account/settings'),
  ('profile_by_username(text)', 'authenticated', 'public', 'a private profile masked unless private.can_see_learner', '/:username'),
  ('private.profile_by_username(text)', 'authenticated', 'public', 'a private profile masked unless private.can_see_learner', '/:username'),
  -- Learner invites (owner, 2026-12-03)
  ('private.invite_code_alphabet()', 'service_role', 'none', '', 'called by new_invite_code'),
  ('private.new_invite_code()', 'service_role', 'none', '', 'default of profiles.invite_code (handle_new_user)'),
  ('private.referral_claim_window()', 'service_role', 'none', '', 'called by claim_referral'),
  ('private.referral_reward_days()', 'service_role', 'none', '', 'called by reward_referral'),
  ('claim_referral(text)', 'authenticated', 'self', 'changes auth.uid()''s own profile only (a new account, once, never itself)', '/api/me/referral'),
  ('private.claim_referral(text)', 'authenticated', 'self', 'changes auth.uid()''s own profile only (a new account, once, never itself)', '/api/me/referral'),
  ('private.reward_referral(uuid)', 'service_role', 'none', '', 'called by settle_payment'),
  ('private.platform_audit(text, jsonb, uuid, uuid)', 'service_role', 'none', 'the grant is the gate', 'admin_set_plan_price, admin_set_school_pass_terms, admin_create_price_offer, admin_stop_price_offer, admin_grant_time, admin_send_free_pass, admin_resend_free_pass, admin_withdraw_free_pass, accept_free_pass, settle_payment, su_save_cost_category, su_archive_cost_category, su_save_cost_entry, su_delete_cost_entry, su_save_economics_target'),
  ('private.platform_audit_append_only()', 'trigger', 'none', '', 'trigger on platform_audit_events'),
  ('record_acquisition(text, text, text, text, text, text, timestamp with time zone)', 'authenticated', 'self', 'writes only auth.uid()''s own row', '/welcome action (server, learner session)'),
  ('private.record_acquisition(text, text, text, text, text, text, timestamp with time zone)', 'authenticated', 'self', 'writes only auth.uid()''s own row', '/welcome action (server, learner session)'),
  ('private.acquisition_channel(learner_acquisition)', 'service_role', 'none', '', 'called by admin_conversion, ue_passes, ue_window, su_unit_economics_breakdown, su_customer_personas'),
  ('private.own_pass_codes()', 'service_role', 'none', '', 'called by current_price, pass_prices, start_pass_checkout, admin_set_plan_price, admin_create_price_offer'),
  ('private.current_price(uuid)', 'service_role', 'none', '', 'called by start_pass_checkout, pass_prices'),
  ('pass_prices()', 'anon', 'public', 'prices of DriveRush''s own passes only', '/pass, /api/pass-offer, /start (server)'),
  ('private.pass_prices()', 'anon', 'public', 'prices of DriveRush''s own passes only', '/pass, /api/pass-offer, /start (server)'),
  ('admin_set_plan_price(text, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('private.admin_set_plan_price(text, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('admin_set_school_pass_terms(integer, integer, integer, integer, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('private.admin_set_school_pass_terms(integer, integer, integer, integer, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('admin_create_price_offer(text, integer, text, timestamp with time zone, timestamp with time zone)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('private.admin_create_price_offer(text, integer, text, timestamp with time zone, timestamp with time zone)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('admin_stop_price_offer(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('private.admin_stop_price_offer(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Pricing page (session)'),
  ('admin_grant_time(uuid, integer, integer, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console learner page (session)'),
  ('private.admin_grant_time(uuid, integer, integer, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console learner page (session)'),
  ('private.add_free_time(uuid, integer, integer)', 'service_role', 'none', '', 'called by admin_grant_time, accept_free_pass'),
  ('admin_send_free_pass(text, text, integer, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('private.admin_send_free_pass(text, text, integer, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('admin_resend_free_pass(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('private.admin_resend_free_pass(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('admin_withdraw_free_pass(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('private.admin_withdraw_free_pass(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('admin_free_passes()', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('private.admin_free_passes()', 'authenticated', 'su', 'private.is_su', 'DriveRush console Free passes page (session)'),
  ('free_pass_for_me(uuid)', 'authenticated', 'public', 'details only for the caller''s confirmed email; else state and a masked email', '/free-pass/:inviteId (session)'),
  ('private.free_pass_for_me(uuid)', 'authenticated', 'public', 'details only for the caller''s confirmed email; else state and a masked email', '/free-pass/:inviteId (session)'),
  ('accept_free_pass(uuid)', 'authenticated', 'self', 'the invite''s email is the caller''s confirmed email', '/free-pass/:inviteId (session)'),
  ('private.accept_free_pass(uuid)', 'authenticated', 'self', 'the invite''s email is the caller''s confirmed email', '/free-pass/:inviteId (session)'),
  ('private.email_free_pass(uuid)', 'service_role', 'none', 'callers are guarded', 'admin_send_free_pass, admin_resend_free_pass'),
  ('private.reverse_referral(uuid, text)', 'service_role', 'none', '', 'called by refund_payment'),
  ('my_referrals()', 'authenticated', 'self', 'answers for auth.uid(); friends by name, never an email or id', '/account/invites'),
  ('private.my_referrals()', 'authenticated', 'self', 'answers for auth.uid(); friends by name, never an email or id', '/account/invites'),
  ('admin_referral_stats(integer)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console, Insights (session)'),
  ('private.admin_referral_stats(integer)', 'authenticated', 'admin', 'private.is_staff', 'DriveRush console, Insights (session)'),
  -- Unit economics (owner, 2026-12-10): su only
  ('su_unit_economics(date, date, text, uuid, text, integer, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_unit_economics(date, date, text, uuid, text, integer, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_unit_economics_breakdown(date, date, uuid, text, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_unit_economics_breakdown(date, date, uuid, text, integer)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_customer_personas(date, date, text, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_customer_personas(date, date, text, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_cost_categories()', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_cost_categories()', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_cost_entries(date, date)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_cost_entries(date, date)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_economics_targets()', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_economics_targets()', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_save_cost_category(uuid, text, text, text, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_save_cost_category(uuid, text, text, text, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_archive_cost_category(uuid, boolean)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_archive_cost_category(uuid, boolean)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_save_cost_entry(uuid, uuid, date, date, integer, text, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_save_cost_entry(uuid, uuid, date, date, integer, text, text)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_delete_cost_entry(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_delete_cost_entry(uuid)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('su_save_economics_target(text, text, numeric, numeric, numeric)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.su_save_economics_target(text, text, numeric, numeric, numeric)', 'authenticated', 'su', 'private.is_su', 'DriveRush console Unit economics page (session)'),
  ('private.ue_passes(text, uuid, text)', 'service_role', 'none', '', 'called by ue_window, su_unit_economics_breakdown, su_customer_personas'),
  ('private.ue_window(date, date, text, uuid, text, integer, text)', 'service_role', 'none', '', 'called by su_unit_economics'),
  ('private.ue_spend(date, date)', 'service_role', 'none', '', 'called by ue_window, su_unit_economics_breakdown, su_cost_entries'),
  -- Triggers
  ('private.enforce_invite_admin_limit()', 'trigger', 'none', '', 'trigger on school_member_invites'),
  ('private.enforce_member_admin_limit()', 'trigger', 'none', '', 'trigger on school_members'),
  ('private.handle_auth_user_updated()', 'trigger', 'none', '', 'trigger on auth.users'),
  ('private.handle_new_user()', 'trigger', 'none', '', 'trigger on auth.users'),
  ('private.profiles_referral_guard()', 'trigger', 'none', '', 'trigger on profiles'),
  ('private.referral_rewards_append_only()', 'trigger', 'none', '', 'trigger on referral_rewards'),
  ('private.promos_before_write()', 'trigger', 'none', '', 'trigger on promos'),
  ('private.promos_before_delete()', 'trigger', 'none', '', 'trigger on promos'),
  ('private.audit_promo_change()', 'trigger', 'none', '', 'trigger on promos'),
  ('private.audit_advertiser_change()', 'trigger', 'none', '', 'trigger on advertisers'),
  ('private.audit_promo_placement()', 'trigger', 'none', '', 'trigger on promo_placements'),
  ('private.set_updated_at()', 'trigger', 'none', '', 'triggers on profiles, schools, school_branches, school_profiles, subscriptions, school_payment_settings, learner_progress');

-- ── Tables ─────────────────────────────────────────────────────────────
-- anon / authenticated: the privileges the role holds, as 'SELECT' or
-- 'SELECT, UPDATE(col, col)' ('' for none). The grants live in
-- supabase/schemas/_grants/table_privileges.sql; each table's rls file opens
-- with the same reads/writes block.
create table tests.table_access (
  tbl text primary key,
  anon text not null,
  authenticated text not null,
  reads text not null,
  writes text not null
);

insert into tests.table_access (tbl, anon, authenticated, reads, writes) values
  ('learner_progress', '', 'SELECT, INSERT(data, store, track_id, user_id, version), UPDATE(data, store, track_id, user_id, version), DELETE', 'own rows; schools their own track via school_student_progress', 'own rows; a school track only while its pass runs (can_write_progress)'),
  ('learner_subscriptions', '', 'SELECT', 'own rows; staff', 'settle_payment, refund_payment (service role); staff grants; reward_referral'),
  ('learner_tracks', '', 'SELECT', 'own rows; staff', 'handle_new_user, settle_payment, choose_track'),
  ('catalog_courses', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_units', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_challenges', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_levels', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_level_aliases', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_signs', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_blocks', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_skills', '', 'SELECT', 'staff', 'catalog_sync'),
  ('catalog_meta', '', 'SELECT', 'staff', 'catalog_sync'),
  ('learner_events', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_level_progress', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_task_progress', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_rule_faults', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_sign_progress', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_mock_results', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_daily_activity', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_track_summary', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_block_progress', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_skill_progress', '', 'SELECT', 'staff; schools and staff through the progress reads', 'record_learner_events (ingest), merge_progress_blob'),
  ('learner_lesson_progress', '', 'SELECT', 'staff; the learner through my_theory_progress', 'refresh_theory_progress (from refresh_track_summary)'),
  ('learner_chapter_progress', '', 'SELECT', 'staff', 'refresh_theory_progress (from refresh_track_summary)'),
  ('learner_course_progress', '', 'SELECT', 'staff', 'refresh_theory_progress (from refresh_track_summary)'),
  ('learner_lesson_attempts', '', 'SELECT', 'own rows; staff; schools and staff through school_theory_overview, school_theory_lesson', 'record_learner_events (ingest)'),
  ('platform_daily_stats', '', 'SELECT', 'staff', 'progress_nightly'),
  ('learner_point_items', '', '', 'no client; the leaderboard functions', 'raise_points, refresh_learner_points'),
  ('learner_points', '', '', 'no client; leaderboard, my_leaderboard_rank (names, schools, points; no ids)', 'refresh_learner_points'),
  ('learner_points_week', '', '', 'no client; leaderboard, my_leaderboard_rank (names, schools, points; no ids)', 'refresh_learner_points'),
  ('learner_board_standings', '', '', 'no client; notify_nudges (names masked as the boards mask them)', 'refresh_board_standings'),
  ('cost_categories', '', '', 'no client; the su through su_cost_categories and the unit economics reports', 'su_save_cost_category, su_archive_cost_category (su)'),
  ('cost_entries', '', '', 'no client; the su through su_cost_entries and the unit economics reports', 'su_save_cost_entry, su_delete_cost_entry (su)'),
  ('economics_targets', '', '', 'no client; the su through su_economics_targets and su_unit_economics', 'migrations; su_save_economics_target (su)'),
  ('referral_rewards', '', 'SELECT', 'the inviter; staff', 'reward_referral (settle_payment), reverse_referral (refund_payment); append-only'),
  ('payments', '', 'SELECT(amount_kes, branch_id, created_at, deal_percent, driverush_share_kes, fee_kes, id, list_price_kes, live_percent, live_share_kes, period, plan_id, price_offer_id, provider, provider_ref, school_id, school_share_kes, self_enrol_cover_kes, self_enrol_fee_kes, settled_at, status)', 'payer; school owner; staff (admins via school_earnings); never raw, checkout_url, payer_user_id', 'start_pass_checkout; settle/fail/refund_payment (service role)'),
  ('plans', 'SELECT', 'SELECT', 'anyone (active); staff (all)', 'migrations; admin_set_plan_price, admin_set_school_pass_terms (su)'),
  ('price_offers', '', 'SELECT', 'staff', 'admin_create_price_offer, admin_stop_price_offer (su)'),
  ('learner_acquisition', '', 'SELECT', 'staff', 'record_acquisition (the learner, once)'),
  ('platform_audit_events', '', 'SELECT', 'su', 'private.platform_audit only (append-only)'),
  ('profiles', '', 'SELECT', 'own; staff', 'handle_new_user; complete_onboarding, update_my_profile'),
  ('school_branches', '', 'SELECT', 'staff; school members; linked learners', 'school_create_branch, school_update_branch, school_update_branch_details'),
  ('school_member_branches', '', 'SELECT', 'staff; school members', 'school_add_admin, school_set_admin_branches'),
  ('school_member_invites', '', 'SELECT', 'staff; school owner', 'school_add_admin, admin_* functions, match_pending_invites'),
  ('school_liveries', 'SELECT(banner, base_color, created_at, id, label, marks, paint, posters, published_at, rail, school_id, status, thumbs, top_board)', 'SELECT(banner, base_color, created_at, id, label, marks, paint, posters, published_at, rail, school_id, status, thumbs, top_board), INSERT(banner, base_color, label, marks, paint, posters, rail, school_id, thumbs, top_board), UPDATE(banner, base_color, label, marks, paint, posters, rail, thumbs, top_board), DELETE', 'anyone: live liveries of active schools; staff: all', 'staff only (policies + admin_publish_livery, admin_retire_livery), livery:publish included'),
  ('school_members', '', 'SELECT', 'staff; school members', 'admin_* functions, school_add_admin, school_remove_admin'),
  ('school_payment_settings', '', 'SELECT', 'school owner; staff', 'admin_set_school_payments, admin_review_bank, school_request_bank, school_set_pass_price, admin_allow_bank_change'),
  ('school_deals', '', 'SELECT', 'the school''s owner and admins; staff', 'admin_set_school_deal, admin_create_school, admin_mark_deal_notified (staff); school_acknowledge_deal (owner); append-only; set_live_deal (school_set_live owner, admin_set_school_live staff)'),
  ('live_settings', '', '', 'no client; staff through live_settings_read, schools through school_live_status', 'migration; admin_set_live_settings (su)'),
  ('school_profiles', 'SELECT(about, brand_ink, brand_paint, email, logo, logo_mono, phone, school_id, socials, tagline, updated_at, website_url, whatsapp)', 'SELECT(about, brand_ink, brand_paint, email, logo, logo_mono, phone, school_id, socials, tagline, updated_at, website_url, whatsapp)', 'anyone: active schools; members and staff: their own', 'school_update_profile (owner, staff); school_set_logo (server)'),
  ('school_sponsorships', '', 'SELECT', 'staff', 'admin_set_sponsorship, admin_end_sponsorship'),
  ('advertisers', '', 'SELECT, INSERT(contact_email, contact_name, kind, name, notes, school_id), UPDATE(archived_at, contact_email, contact_name, name, notes)', 'staff', 'staff only (policies); audited by trigger'),
  ('promos', '', 'SELECT, INSERT(active, advertiser_id, amount_kes, ends_at, ink, kind, media, paid_until, paint, slug, starts_at, title, use_school_livery, weight), UPDATE(active, amount_kes, archived_at, ends_at, ink, media, paid_until, paint, slug, starts_at, title, use_school_livery, weight), DELETE', 'staff; anyone the ones shown now through active_promos', 'staff only (policies, promos_before_write: 5-livery cap); audited by trigger'),
  ('promo_placements', '', 'SELECT, INSERT(active, promo_id, slot), UPDATE(active, promo_id, slot), DELETE', 'staff', 'staff only (policies); audited by trigger'),
  ('promo_audit_events', '', 'SELECT', 'staff', 'triggers on advertisers, promos, promo_placements only (append-only)'),
  ('school_student_links', '', 'SELECT', 'own links; the school''s owner and admins; staff', 'school_* and learner_* link functions, settle_payment'),
  ('school_audit_events', '', 'SELECT', 'owner of the school; an admin their own rows; staff', 'private.audit only (append-only)'),
  ('notification_kinds', '', 'SELECT', 'anyone signed in (the catalogue)', 'notification_kinds_sync only'),
  ('notifications', '', 'SELECT', 'the person told, their own', 'private.notify; mark_notifications_read'),
  ('notification_preferences', '', 'SELECT', 'the person, their own', 'set_notification_preference'),
  ('notification_scopes', '', 'SELECT', 'the person, their own', 'set_notification_scope'),
  ('school_invite_declines', '', 'SELECT', 'the learner; staff; never the school', 'learner_decline_school_link; settle_payment, learner_accept_school_link remove'),
  ('school_subscriptions', '', 'SELECT', 'school owner; staff', 'service role'),
  ('schools', '', 'SELECT', 'staff; members; linked learners', 'admin_create_school, admin_set_school_status'),
  ('ledger_books', '', 'SELECT', 'staff; the school''s owner (its book)', 'private.post_entry (ledger_platform_book, ledger_school_book)'),
  ('ledger_accounts', '', 'SELECT', 'staff; the book''s school owner', 'ledger_seed_chart'),
  ('journal_entries', '', 'SELECT', 'staff; the school''s owner (its book)', 'private.post_entry only'),
  ('journal_lines', '', 'SELECT', 'staff; the school''s owner (its book)', 'private.post_entry only'),
  ('ledger_periods', '', 'SELECT', 'staff', 'admin_close_period, admin_reopen_period'),
  ('revenue_schedules', '', 'SELECT', 'staff', 'ledger_open_schedule, ledger_recognise, ledger_post_refund'),
  ('paystack_settlements', '', 'SELECT', 'staff; the school''s owner', 'ledger_record_settlement (payments function, hourly)'),
  ('paystack_banks', '', 'SELECT', 'anyone signed in', 'replace_paystack_banks (payments function, daily)'),
  ('school_subaccounts', '', '', 'no client; staff through admin_school_subaccounts', 'record_school_subaccount, record_paystack_state (the payments function)'),
  ('paystack_checks', '', '', 'no client; staff through admin_paystack_check', 'finish_paystack_run (the last job of a run), record_paystack_check (tests)'),
  ('paystack_runs', '', '', 'no client; staff through admin_paystack_check', 'start_paystack_run, count_paystack_job, finish_paystack_run'),
  ('paystack_businesses', '', '', 'no client; the check and the jobs', 'migrations only (the switch is data)'),
  ('outbound_emails', '', '', 'no client; the email function (service role)', 'private.queue_email (the changes that send an email); claim/ack_outbound_email'),
  ('email_unsubscribes', '', '', 'no client; the person through my_emails_off, the server through link_emails_off', 'set_my_emails (the person), set_link_emails (the server, from a signed link)'),
  ('free_pass_invites', '', '', 'no client; the su through admin_free_passes, the person through free_pass_for_me', 'admin_send_free_pass, admin_resend_free_pass, admin_withdraw_free_pass (su); accept_free_pass (the person)'),
  ('push_subscriptions', '', '', 'no client; the email function (service role)', 'save/remove_push_subscription; ack_notification_push, prune_notifications'),
  ('nudge_outcomes', '', '', 'no client; notify_nudges (the weighted pick)', 'record_nudge_outcomes'),
  ('user_roles', '', 'SELECT', 'own; su', 'handle_new_user; grant/revoke_platform_role');

create table tests.policy_access (
  tbl text not null,
  policy text not null,
  cmd text not null,
  roles text not null,
  primary key (tbl, policy)
);

insert into tests.policy_access (tbl, policy, cmd, roles) values
  ('learner_progress', 'learner_progress: delete own', 'DELETE', 'authenticated'),
  ('learner_progress', 'learner_progress: insert own', 'INSERT', 'authenticated'),
  ('learner_progress', 'learner_progress: read own', 'SELECT', 'authenticated'),
  ('learner_progress', 'learner_progress: update own', 'UPDATE', 'authenticated'),
  ('learner_subscriptions', 'learner_subscriptions: read own or staff', 'SELECT', 'authenticated'),
  ('learner_tracks', 'learner_tracks: read own or staff', 'SELECT', 'authenticated'),
  ('catalog_courses', 'catalog_courses: staff read', 'SELECT', 'authenticated'),
  ('catalog_units', 'catalog_units: staff read', 'SELECT', 'authenticated'),
  ('catalog_challenges', 'catalog_challenges: staff read', 'SELECT', 'authenticated'),
  ('catalog_levels', 'catalog_levels: staff read', 'SELECT', 'authenticated'),
  ('catalog_level_aliases', 'catalog_level_aliases: staff read', 'SELECT', 'authenticated'),
  ('catalog_signs', 'catalog_signs: staff read', 'SELECT', 'authenticated'),
  ('catalog_blocks', 'catalog_blocks: staff read', 'SELECT', 'authenticated'),
  ('catalog_skills', 'catalog_skills: staff read', 'SELECT', 'authenticated'),
  ('catalog_meta', 'catalog_meta: staff read', 'SELECT', 'authenticated'),
  ('learner_events', 'learner_events: staff read', 'SELECT', 'authenticated'),
  ('learner_level_progress', 'learner_level_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_task_progress', 'learner_task_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_rule_faults', 'learner_rule_faults: staff read', 'SELECT', 'authenticated'),
  ('learner_sign_progress', 'learner_sign_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_mock_results', 'learner_mock_results: staff read', 'SELECT', 'authenticated'),
  ('learner_daily_activity', 'learner_daily_activity: staff read', 'SELECT', 'authenticated'),
  ('learner_track_summary', 'learner_track_summary: staff read', 'SELECT', 'authenticated'),
  ('learner_block_progress', 'learner_block_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_skill_progress', 'learner_skill_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_lesson_progress', 'learner_lesson_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_chapter_progress', 'learner_chapter_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_course_progress', 'learner_course_progress: staff read', 'SELECT', 'authenticated'),
  ('learner_lesson_attempts', 'learner_lesson_attempts: own or staff read', 'SELECT', 'authenticated'),
  ('platform_daily_stats', 'platform_daily_stats: staff read', 'SELECT', 'authenticated'),
  ('payments', 'payments: payer, school owner or staff read', 'SELECT', 'authenticated'),
  ('plans', 'plans: guests read active', 'SELECT', 'anon'),
  ('plans', 'plans: signed-in read active, staff read all', 'SELECT', 'authenticated'),
  ('price_offers', 'price_offers: staff read', 'SELECT', 'authenticated'),
  ('learner_acquisition', 'learner_acquisition: staff read', 'SELECT', 'authenticated'),
  ('platform_audit_events', 'platform_audit_events: su read', 'SELECT', 'authenticated'),
  ('profiles', 'profiles: read own or staff', 'SELECT', 'authenticated'),
  ('school_branches', 'school_branches: staff, members and linked learners read', 'SELECT', 'authenticated'),
  ('school_member_branches', 'school_member_branches: staff and members read', 'SELECT', 'authenticated'),
  ('school_member_invites', 'school_member_invites: staff and owner read', 'SELECT', 'authenticated'),
  ('school_liveries', 'school_liveries: anyone reads live liveries', 'SELECT', 'anon'),
  ('school_liveries', 'school_liveries: anyone reads live liveries, staff read all', 'SELECT', 'authenticated'),
  ('school_liveries', 'school_liveries: staff insert drafts', 'INSERT', 'authenticated'),
  ('school_liveries', 'school_liveries: staff update', 'UPDATE', 'authenticated'),
  ('school_liveries', 'school_liveries: staff delete all but the live one', 'DELETE', 'authenticated'),
  ('school_members', 'school_members: staff and members read', 'SELECT', 'authenticated'),
  ('school_payment_settings', 'school_payment_settings: owner or staff read', 'SELECT', 'authenticated'),
  ('school_deals', 'school_deals: school team or staff read', 'SELECT', 'authenticated'),
  ('school_profiles', 'school_profiles: anyone reads active schools', 'SELECT', 'anon'),
  ('school_profiles', 'school_profiles: public if active; members and staff', 'SELECT', 'authenticated'),
  ('school_sponsorships', 'school_sponsorships: staff read', 'SELECT', 'authenticated'),
  ('advertisers', 'advertisers: staff read', 'SELECT', 'authenticated'),
  ('advertisers', 'advertisers: staff insert', 'INSERT', 'authenticated'),
  ('advertisers', 'advertisers: staff update', 'UPDATE', 'authenticated'),
  ('promos', 'promos: staff read', 'SELECT', 'authenticated'),
  ('promos', 'promos: staff insert', 'INSERT', 'authenticated'),
  ('promos', 'promos: staff update', 'UPDATE', 'authenticated'),
  ('promos', 'promos: staff delete', 'DELETE', 'authenticated'),
  ('promo_placements', 'promo_placements: staff read', 'SELECT', 'authenticated'),
  ('promo_placements', 'promo_placements: staff insert', 'INSERT', 'authenticated'),
  ('promo_placements', 'promo_placements: staff update', 'UPDATE', 'authenticated'),
  ('promo_placements', 'promo_placements: staff delete', 'DELETE', 'authenticated'),
  ('promo_audit_events', 'promo_audit_events: staff read', 'SELECT', 'authenticated'),
  ('school_student_links', 'school_student_links: learner, school or staff read', 'SELECT', 'authenticated'),
  ('school_audit_events', 'school_audit_events: owner, own actions or staff read', 'SELECT', 'authenticated'),
  ('notification_kinds', 'notification_kinds: signed-in read', 'SELECT', 'authenticated'),
  ('notifications', 'notifications: own read', 'SELECT', 'authenticated'),
  ('notification_preferences', 'notification_preferences: own read', 'SELECT', 'authenticated'),
  ('notification_scopes', 'notification_scopes: own read', 'SELECT', 'authenticated'),
  ('school_invite_declines', 'school_invite_declines: read own or staff', 'SELECT', 'authenticated'),
  ('school_subscriptions', 'school_subscriptions: owner or staff read', 'SELECT', 'authenticated'),
  ('schools', 'schools: staff, members and linked learners read', 'SELECT', 'authenticated'),
  ('ledger_books', 'ledger_books: staff or the school''s owner read', 'SELECT', 'authenticated'),
  ('ledger_accounts', 'ledger_accounts: staff or the book''s school owner read', 'SELECT', 'authenticated'),
  ('journal_entries', 'journal_entries: staff or the school''s owner read', 'SELECT', 'authenticated'),
  ('journal_lines', 'journal_lines: staff or the school''s owner read', 'SELECT', 'authenticated'),
  ('ledger_periods', 'ledger_periods: staff read', 'SELECT', 'authenticated'),
  ('revenue_schedules', 'revenue_schedules: staff read', 'SELECT', 'authenticated'),
  ('paystack_settlements', 'paystack_settlements: staff or the school''s owner read', 'SELECT', 'authenticated'),
  ('paystack_banks', 'paystack_banks: signed in read', 'SELECT', 'authenticated'),
  ('learner_point_items', 'learner_point_items: clients no access', 'ALL', 'anon,authenticated'),
  ('learner_points', 'learner_points: clients no access', 'ALL', 'anon,authenticated'),
  ('school_subaccounts', 'school_subaccounts: clients no access', 'ALL', 'anon,authenticated'),
  ('live_settings', 'live_settings: clients no access', 'ALL', 'anon,authenticated'),
  ('paystack_checks', 'paystack_checks: clients no access', 'ALL', 'anon,authenticated'),
  ('paystack_runs', 'paystack_runs: clients no access', 'ALL', 'anon,authenticated'),
  ('paystack_businesses', 'paystack_businesses: clients no access', 'ALL', 'anon,authenticated'),
  ('outbound_emails', 'outbound_emails: clients no access', 'ALL', 'anon,authenticated'),
  ('email_unsubscribes', 'email_unsubscribes: clients no access', 'ALL', 'anon,authenticated'),
  ('free_pass_invites', 'free_pass_invites: clients no access', 'ALL', 'anon,authenticated'),
  ('push_subscriptions', 'push_subscriptions: clients no access', 'ALL', 'anon,authenticated'),
  ('nudge_outcomes', 'nudge_outcomes: clients no access', 'ALL', 'anon,authenticated'),
  ('learner_points_week', 'learner_points_week: clients no access', 'ALL', 'anon,authenticated'),
  ('learner_board_standings', 'learner_board_standings: clients no access', 'ALL', 'anon,authenticated'),
  ('cost_categories', 'cost_categories: clients no access', 'ALL', 'anon,authenticated'),
  ('cost_entries', 'cost_entries: clients no access', 'ALL', 'anon,authenticated'),
  ('economics_targets', 'economics_targets: clients no access', 'ALL', 'anon,authenticated'),
  ('referral_rewards', 'referral_rewards: inviter or staff read', 'SELECT', 'authenticated'),
  ('user_roles', 'user_roles: read own or su', 'SELECT', 'authenticated');

grant select on all tables in schema tests to anon, authenticated, service_role;

-- ── Personas ───────────────────────────────────────────────────────────
-- tests.make_persona creates an account the way Supabase Auth does
-- (auth.users; handle_new_user adds the profile and `user` role), confirmed
-- unless p_confirmed is false, optionally with a platform role, and
-- onboarded (owner, 2026-12-04: a username `<label>_<n>`, public) unless
-- p_onboarded is false.
-- tests.become switches the transaction to a caller: 'anon', 'service', a
-- user id (password session) or 'otp:<user id>' (emailed-code session).
-- tests.sqlstate_as and tests.value_as run one statement as that caller and
-- return the SQLSTATE it raised or the value it returned; the statement is
-- always rolled back.
create sequence tests.persona_seq;

create function tests.make_persona(
  p_label text,
  p_role public.app_role default null,
  p_confirmed boolean default true,
  p_email text default null,
  p_onboarded boolean default true
)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
  v_n bigint := nextval('tests.persona_seq');
begin
  insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
  values (
    v_id,
    coalesce(p_email, format('%s-%s@security.test', lower(p_label), v_n)),
    'authenticated',
    'authenticated',
    jsonb_build_object('full_name', initcap(p_label)),
    case when p_confirmed then now() end
  );
  if p_role is not null then
    insert into public.user_roles (user_id, role) values (v_id, p_role) on conflict do nothing;
  end if;
  if p_onboarded then
    update public.profiles
       set username = left(regexp_replace(lower(p_label), '[^a-z0-9_]+', '_', 'g'), 14) || '_' || v_n,
           onboarded_at = now()
     where id = v_id;
  end if;
  return v_id;
end;
$$;

-- The claims Supabase Auth signs for this user. amr says how they signed in
-- ('password', 'oauth' for Google, or 'otp'), then 'totp' when they gave an
-- authenticator code (aal2: two-step sign-in, owner 2026-12-06; the
-- default, as staff sign in); user_role is what custom_access_token_hook adds.
create function tests.claims_for(p_user uuid, p_method text default 'password', p_aal text default 'aal2')
returns jsonb
language sql
stable
as $$
  select public.custom_access_token_hook(jsonb_build_object(
    'user_id', p_user,
    'claims', jsonb_build_object(
      'sub', p_user,
      'role', 'authenticated',
      'aal', p_aal,
      'amr', jsonb_build_array(jsonb_build_object('method', p_method, 'timestamp', 0))
             || case when p_aal = 'aal2'
                     then jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', 0))
                     else '[]'::jsonb end
    )
  )) -> 'claims';
$$;

create function tests.become(p_who text)
returns void
language plpgsql
as $$
declare
  v_claims jsonb;
  v_role text;
begin
  if p_who = 'anon' then
    v_claims := '{"role": "anon"}';
    v_role := 'anon';
  elsif p_who = 'service' then
    v_claims := '{"role": "service_role"}';
    v_role := 'service_role';
  elsif p_who like 'otp:%' then
    v_claims := tests.claims_for(substr(p_who, 5)::uuid, 'otp');
    v_role := 'authenticated';
  elsif p_who like 'aal1:%' then
    -- A password session before its authenticator code.
    v_claims := tests.claims_for(substr(p_who, 6)::uuid, 'password', 'aal1');
    v_role := 'authenticated';
  else
    v_claims := tests.claims_for(p_who::uuid);
    v_role := 'authenticated';
  end if;
  perform set_config('request.jwt.claims', v_claims::text, true);
  perform set_config('role', v_role, true);
end;
$$;

-- Back to the test runner's own role (postgres).
create function tests.unbecome()
returns void
language plpgsql
as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function tests.sqlstate_as(p_who text, p_sql text)
returns text
language plpgsql
as $$
begin
  begin
    perform tests.become(p_who);
    execute p_sql;
    raise exception using errcode = 'P9999';
  exception when others then
    if sqlstate = 'P9999' then
      return 'ok';
    end if;
    return sqlstate;
  end;
end;
$$;

create function tests.value_as(p_who text, p_sql text)
returns text
language plpgsql
as $$
declare
  v text;
begin
  begin
    perform tests.become(p_who);
    execute p_sql into v;
    raise exception using errcode = 'P9998', message = coalesce(v, '<null>');
  exception when others then
    if sqlstate = 'P9998' then
      return sqlerrm;
    end if;
    return 'ERROR ' || sqlstate;
  end;
end;
$$;

-- Runs one statement as that caller and keeps its effects (unlike
-- sqlstate_as and value_as), returning its single value as text ('' for
-- none, as from a void function). Errors
-- propagate, so use it only for calls that must succeed.
create function tests.run_as(p_who text, p_sql text)
returns text
language plpgsql
as $$
declare
  v text;
begin
  perform tests.become(p_who);
  execute p_sql into v;
  perform tests.unbecome();
  return coalesce(v, '');
end;
$$;

-- Makes a school public (a logo and a tagline; its branches are open), as
-- its owner would: a school sells passes only once it is.
create function tests.make_ready(p_school uuid)
returns void
language sql
as $$
  insert into public.school_profiles (school_id, tagline, logo)
  values (p_school, 'Learn with us',
          jsonb_build_object('path', p_school::text || '/logo/0123456789abcdef.webp', 'width', 10, 'height', 10))
  on conflict (school_id) do update set tagline = excluded.tagline, logo = excluded.logo;
$$;

-- Gives a school a live bank DriveRush approved (a demo subaccount Paystack
-- never sees), unless it has one: a school adds students only once it takes
-- payments (owner, 2026-12-11; private.school_takes_payments).
create function tests.make_paying(p_school uuid)
returns void
language sql
as $$
  insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label)
  values (p_school, 'PAY' || upper(substr(replace(p_school::text, '-', ''), 1, 8)),
          700, 'ACCT_demo_' || substr(replace(p_school::text, '-', ''), 1, 12), 'Demo ••0000')
  on conflict (school_id) do update
    set paystack_subaccount_code = coalesce(public.school_payment_settings.paystack_subaccount_code,
                                            excluded.paystack_subaccount_code),
        bank_label = coalesce(public.school_payment_settings.bank_label, excluded.bank_label),
        is_active = true;
  -- A bank live long enough to be changed (owner, 2026-12-19: a live bank
  -- stays 30 days); the bank rules' own tests set their dates.
  update public.school_payment_settings set bank_live_since = now() - interval '60 days'
   where school_id = p_school;
  -- Its owner accepted its deals (owner, 2026-12-11: no new students before).
  update public.school_deals set acknowledged_at = now()
   where school_id = p_school and acknowledged_at is null;
$$;

-- A school track for a learner with a running school pass on it (a staff
-- grant, so no payment or ledger rows), as settle_payment leaves a paid
-- learner. Returns the track.
create function tests.give_school_pass(p_user uuid, p_school uuid, p_days integer default 60)
returns uuid
language plpgsql
as $$
declare
  v_track uuid;
begin
  insert into public.learner_tracks (user_id, school_id, copied_from)
  values (p_user, p_school, private.ensure_own_track(p_user))
  on conflict (user_id, school_id) where school_id is not null do update set chosen_at = now()
  returning id into v_track;
  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select p_user, v_track, p.id, now() - interval '1 day', now() + make_interval(days => p_days), 'grant'
    from public.plans as p where p.code = 'school_pass';
  return v_track;
end;
$$;


-- ── A small world ──────────────────────────────────────────────────────
-- Two schools, their staff and learners, made directly (the guards are tested
-- separately). Returns every id by name:
--   su, staff                 DriveRush su and admin
--   school_a (a1, a2), school_b (b1)
--   owner_a, admin_a1 (branch a1), admin_a2 (branch a2), owner_b
--   learner_a1, learner_a2    enrolled with school A, its pass running
--   learner_b                 enrolled with school B, its pass running
--   learner_free              no link
--   track_a1, track_a2, track_b  their school tracks
--   link_a1, link_a2, link_b
create function tests.make_world()
returns jsonb
language plpgsql
as $$
declare
  w jsonb := '{}'::jsonb;
  v uuid;
  v_member uuid;
begin
  w := w || jsonb_build_object('su', tests.make_persona('su', 'driverush_su'));
  w := w || jsonb_build_object('staff', tests.make_persona('staff', 'driverush_admin'));

  insert into public.schools (slug, name)
  values ('test-a-' || nextval('tests.persona_seq'), 'Test School A')
  returning id into v;
  w := w || jsonb_build_object('school_a', v);
  insert into public.schools (slug, name)
  values ('test-b-' || nextval('tests.persona_seq'), 'Test School B') returning id into v;
  w := w || jsonb_build_object('school_b', v);

  insert into public.school_branches (school_id, name) values ((w ->> 'school_a')::uuid, 'Branch A1') returning id into v;
  w := w || jsonb_build_object('a1', v);
  insert into public.school_branches (school_id, name) values ((w ->> 'school_a')::uuid, 'Branch A2') returning id into v;
  w := w || jsonb_build_object('a2', v);
  insert into public.school_branches (school_id, name) values ((w ->> 'school_b')::uuid, 'Branch B1') returning id into v;
  w := w || jsonb_build_object('b1', v);

  w := w || jsonb_build_object('owner_a', tests.make_persona('owner_a'));
  w := w || jsonb_build_object('admin_a1', tests.make_persona('admin_a1'));
  w := w || jsonb_build_object('admin_a2', tests.make_persona('admin_a2'));
  w := w || jsonb_build_object('owner_b', tests.make_persona('owner_b'));

  insert into public.school_members (school_id, user_id, role) values
    ((w ->> 'school_a')::uuid, (w ->> 'owner_a')::uuid, 'owner'),
    ((w ->> 'school_b')::uuid, (w ->> 'owner_b')::uuid, 'owner');
  insert into public.school_members (school_id, user_id, role)
  values ((w ->> 'school_a')::uuid, (w ->> 'admin_a1')::uuid, 'admin') returning id into v_member;
  w := w || jsonb_build_object('member_a1', v_member);
  insert into public.school_member_branches (member_id, branch_id, school_id)
  values (v_member, (w ->> 'a1')::uuid, (w ->> 'school_a')::uuid);
  insert into public.school_members (school_id, user_id, role)
  values ((w ->> 'school_a')::uuid, (w ->> 'admin_a2')::uuid, 'admin') returning id into v_member;
  w := w || jsonb_build_object('member_a2', v_member);
  insert into public.school_member_branches (member_id, branch_id, school_id)
  values (v_member, (w ->> 'a2')::uuid, (w ->> 'school_a')::uuid);

  -- School B's admin, and someone who is an admin of both schools (people
  -- work for more than one school: owner, 2026-11-30).
  w := w || jsonb_build_object('admin_b1', tests.make_persona('admin_b1'));
  insert into public.school_members (school_id, user_id, role)
  values ((w ->> 'school_b')::uuid, (w ->> 'admin_b1')::uuid, 'admin') returning id into v_member;
  w := w || jsonb_build_object('member_b1', v_member);
  insert into public.school_member_branches (member_id, branch_id, school_id)
  values (v_member, (w ->> 'b1')::uuid, (w ->> 'school_b')::uuid);
  w := w || jsonb_build_object('admin_ab', tests.make_persona('admin_ab'));
  insert into public.school_members (school_id, user_id, role)
  values ((w ->> 'school_a')::uuid, (w ->> 'admin_ab')::uuid, 'admin') returning id into v_member;
  w := w || jsonb_build_object('member_ab_a', v_member);
  insert into public.school_member_branches (member_id, branch_id, school_id)
  values (v_member, (w ->> 'a1')::uuid, (w ->> 'school_a')::uuid);
  insert into public.school_members (school_id, user_id, role)
  values ((w ->> 'school_b')::uuid, (w ->> 'admin_ab')::uuid, 'admin') returning id into v_member;
  w := w || jsonb_build_object('member_ab_b', v_member);
  insert into public.school_member_branches (member_id, branch_id, school_id)
  values (v_member, (w ->> 'b1')::uuid, (w ->> 'school_b')::uuid);

  w := w || jsonb_build_object('learner_a1', tests.make_persona('learner_a1'));
  w := w || jsonb_build_object('learner_a2', tests.make_persona('learner_a2'));
  w := w || jsonb_build_object('learner_b', tests.make_persona('learner_b'));
  w := w || jsonb_build_object('learner_free', tests.make_persona('learner_free'));

  insert into public.school_student_links (school_id, branch_id, email, user_id)
  select (w ->> 'school_a')::uuid, (w ->> 'a1')::uuid, u.email, u.id from auth.users as u
   where u.id = (w ->> 'learner_a1')::uuid returning id into v;
  perform private.activate_link(v, (w ->> 'learner_a1')::uuid);
  w := w || jsonb_build_object('link_a1', v);
  insert into public.school_student_links (school_id, branch_id, email, user_id)
  select (w ->> 'school_a')::uuid, (w ->> 'a2')::uuid, u.email, u.id from auth.users as u
   where u.id = (w ->> 'learner_a2')::uuid returning id into v;
  perform private.activate_link(v, (w ->> 'learner_a2')::uuid);
  w := w || jsonb_build_object('link_a2', v);
  insert into public.school_student_links (school_id, branch_id, email, user_id)
  select (w ->> 'school_b')::uuid, (w ->> 'b1')::uuid, u.email, u.id from auth.users as u
   where u.id = (w ->> 'learner_b')::uuid returning id into v;
  perform private.activate_link(v, (w ->> 'learner_b')::uuid);
  w := w || jsonb_build_object('link_b', v);

  -- Enrolled means paid (owner, 2026-11-30): a school track with a running
  -- pass for each enrolled learner.
  w := w || jsonb_build_object('track_a1', tests.give_school_pass((w ->> 'learner_a1')::uuid, (w ->> 'school_a')::uuid));
  w := w || jsonb_build_object('track_a2', tests.give_school_pass((w ->> 'learner_a2')::uuid, (w ->> 'school_a')::uuid));
  w := w || jsonb_build_object('track_b', tests.give_school_pass((w ->> 'learner_b')::uuid, (w ->> 'school_b')::uuid));

  insert into public.learner_progress (user_id, track_id, store, data)
  select (w ->> k)::uuid, private.ensure_own_track((w ->> k)::uuid), 'streak', jsonb_build_object('who', k)
    from unnest(array['learner_a1', 'learner_a2', 'learner_b', 'learner_free']) as k;

  return w;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

begin;
create extension if not exists pgtap with schema extensions;

select plan(2);

select ok(
  (select count(*) from tests.function_access) > 0,
  'the function access manifest is loaded'
);

select is_empty(
  $$ select fn from tests.function_access
      where access in ('anon', 'authenticated') and guard = 'none' $$,
  'no client-callable function is declared without a guard'
);

select * from finish();
rollback;
