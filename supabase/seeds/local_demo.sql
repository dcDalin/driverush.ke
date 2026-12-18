-- ===================================================
-- Local demo data (CLI stacks only)
-- ===================================================
-- Two schools with branches, owners and admins, and learners in each state.
-- Every account's password is `driverush-local-1`; the two staff also take
-- an authenticator code from the secret DRIVERUSHLOCALSTAFFTWOSTEP234567.
-- Refuses to do anything unless private.is_local_stack(), so a hosted
-- database never gets it.
--
--   su@driverush.test              DriveRush su
--   admin@driverush.test           DriveRush admin
--   owner@heltz.test               Heltz owner (all branches)
--   cbd.admin@heltz.test           Heltz admin, Nairobi CBD branch
--   westlands.admin@heltz.test     Heltz admin, Westlands branch
--   owner@topgear.test             Top Gear owner
--   amina@learner.test             enrolled with Heltz, Nairobi CBD: paid KES 700 through Heltz
--   brian@learner.test             invited by Heltz, Westlands (joins by paying)
--   chebet@learner.test            invited by both schools (2 pending)
--   dan@learner.test               own pass (staff grant), no school; invited Esther and
--                                  Fatma with his link: Fatma paid, so he earned 7 free days
--   esther@learner.test            free account (joined through Dan's invite, not paid)
--   fatma@learner.test             joined Top Gear by herself (its code, no invite): KES 600
--                                  and the KES 200 self-enrolment fee
--                                  (joined through Dan's invite)
--   gift@learner.test              signed up, not onboarded yet (/welcome asks her name)
--
-- Every account but Gift is onboarded (owner, 2026-12-04: accounts are
-- required, and each picks a name, a username and public or private): the
-- username is the one after the email in the calls below; Esther's profile
-- is private.
--
-- Schools, branches, invites and links are made first, the accounts last;
-- signing up joins nothing, so each owner and admin accepts their invite.
-- Heltz (code HELTZ, KES 700) and Top Gear (TOPGEAR, KES 600) take passes;
-- their subaccount codes are made up (Paystack test mode needs real ones).
-- DriveRush keeps 25% of each Heltz pass and 20% of each Top Gear one
-- (their deals).

create function pg_temp.seed_user(
  p_email text, p_name text, p_username text default null, p_private boolean default false
)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('driverush-local-1', extensions.gen_salt('bf')), now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    jsonb_build_object('full_name', p_name), now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
  if p_username is not null then
    update public.profiles
       set username = p_username, is_private = p_private, onboarded_at = now(),
           username_changed_at = now()
     where id = v_id;
  end if;
  return v_id;
end;
$$;

do $$
declare
  v_heltz uuid;
  v_topgear uuid;
  v_cbd uuid;
  v_westlands uuid;
  v_thika uuid;
  v_dan uuid;
begin
  if not private.is_local_stack() then
    raise notice 'local_demo.sql: not a CLI stack, nothing seeded';
    return;
  end if;

  insert into public.schools (slug, name) values ('heltz', 'Heltz Driving Academy')
  returning id into v_heltz;
  insert into public.schools (slug, name) values ('topgear', 'Top Gear Driving School')
  returning id into v_topgear;

  insert into public.school_branches (school_id, name, town) values (v_heltz, 'Nairobi CBD', 'Nairobi')
  returning id into v_cbd;
  insert into public.school_branches (school_id, name, town) values (v_heltz, 'Westlands', 'Nairobi')
  returning id into v_westlands;
  insert into public.school_branches (school_id, name, town) values (v_topgear, 'Thika Road', 'Nairobi')
  returning id into v_thika;

  insert into public.school_member_invites (school_id, email, role, branch_ids) values
    (v_heltz, 'owner@heltz.test', 'owner', '{}'),
    (v_heltz, 'cbd.admin@heltz.test', 'admin', array[v_cbd]),
    (v_heltz, 'westlands.admin@heltz.test', 'admin', array[v_westlands]),
    (v_topgear, 'owner@topgear.test', 'owner', '{}');

  insert into public.school_student_links (school_id, branch_id, email) values
    (v_heltz, v_cbd, 'amina@learner.test'),
    (v_heltz, v_westlands, 'brian@learner.test'),
    (v_heltz, v_cbd, 'chebet@learner.test'),
    (v_topgear, v_thika, 'chebet@learner.test');

  perform pg_temp.seed_user('su@driverush.test', 'DriveRush Su', 'drsu');
  perform pg_temp.seed_user('admin@driverush.test', 'DriveRush Admin', 'dradmin');
  perform pg_temp.seed_user('owner@heltz.test', 'Heltz Owner', 'heltz_owner');
  perform pg_temp.seed_user('cbd.admin@heltz.test', 'Heltz CBD Admin', 'heltz_cbd');
  perform pg_temp.seed_user('westlands.admin@heltz.test', 'Heltz Westlands Admin', 'heltz_westlands');
  perform pg_temp.seed_user('owner@topgear.test', 'Top Gear Owner', 'topgear_owner');
  perform pg_temp.seed_user('amina@learner.test', 'Amina Learner', 'amina');
  perform pg_temp.seed_user('brian@learner.test', 'Brian Learner', 'brian');
  perform pg_temp.seed_user('chebet@learner.test', 'Chebet Learner', 'chebet');
  v_dan := pg_temp.seed_user('dan@learner.test', 'Dan Learner', 'dan');
  perform pg_temp.seed_user('esther@learner.test', 'Esther Learner', 'esther', true);
  perform pg_temp.seed_user('fatma@learner.test', 'Fatma Learner', 'fatma');
  perform pg_temp.seed_user('gift@learner.test', 'Gift Learner');

  -- Each says yes to their own invite (owner, 2026-11-30: signing up joins
  -- no school; the person accepts).
  perform private.accept_member_invites(u.id)
     from auth.users as u
    where u.email in ('owner@heltz.test', 'cbd.admin@heltz.test',
                      'westlands.admin@heltz.test', 'owner@topgear.test');

  -- People work for more than one school: Top Gear has invited Heltz's CBD
  -- admin, who has not answered yet (the switcher and invite journeys).
  insert into public.school_member_invites (school_id, email, role, branch_ids)
  values (v_topgear, 'cbd.admin@heltz.test', 'admin', array[v_thika]);

  insert into public.user_roles (user_id, role)
  select id, 'driverush_su' from auth.users where email = 'su@driverush.test';
  insert into public.user_roles (user_id, role)
  select id, 'driverush_admin' from auth.users where email = 'admin@driverush.test';

  -- Two-step sign-in (owner, 2026-12-06): staff roles count only after an
  -- authenticator code. Both demo staff have one, on the local-only secret
  -- the tests make codes from (test/support/totp.ts, LOCAL_STAFF_TOTP_SECRET).
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
  select gen_random_uuid(), u.id, 'Local authenticator', 'totp', 'verified',
         'DRIVERUSHLOCALSTAFFTWOSTEP234567', now(), now()
    from auth.users as u
   where u.email in ('su@driverush.test', 'admin@driverush.test');

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select v_dan, private.ensure_own_track(v_dan), p.id, now(), now() + interval '1 month', 'grant'
    from public.plans as p where p.code = 'learner_pass';

  -- Both are public (a logo and a tagline, open branches), so they sell passes.
  -- The logo paths name no real file: the local fixture has no pictures.
  insert into public.school_profiles (school_id, tagline, logo) values
    (v_heltz, 'Learn the board in Nairobi',
     jsonb_build_object('path', v_heltz::text || '/logo/0123456789abcdef.webp', 'width', 256, 'height', 256)),
    (v_topgear, 'Driving lessons on Thika Road',
     jsonb_build_object('path', v_topgear::text || '/logo/0123456789abcdef.webp', 'width', 256, 'height', 256))
  on conflict (school_id) do update set tagline = excluded.tagline, logo = excluded.logo;

  insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
    (v_heltz, 'HELTZ', 700, 'ACCT_local_heltz', 'Equity ••4321'),
    (v_topgear, 'TOPGEAR', 600, 'ACCT_local_topgear', 'KCB ••1188');
  -- Live long enough that the owners may send a different bank (owner,
  -- 2026-12-19: a live bank stays 30 days).
  update public.school_payment_settings set bank_live_since = now() - interval '60 days'
   where school_id in (v_heltz, v_topgear);

  -- Each school's deal with DriveRush (owner, 2026-12-03; a percentage
  -- since 2026-12-06): the percentage of each pass DriveRush keeps, for six
  -- months. Heltz is on the usual 25%; Top Gear agreed 20%. Both owners
  -- accepted theirs (owner, 2026-12-11: until they do, a school takes no
  -- new students).
  insert into public.school_deals (school_id, driverush_percent, starts_on, ends_on, note,
                                   notified_at, acknowledged_at, acknowledged_by)
  values
    (v_heltz, 25, private.kenya_today(), (private.kenya_today() + interval '6 months')::date,
     null, now(), now(), (select id from auth.users where email = 'owner@heltz.test')),
    (v_topgear, 20, private.kenya_today(), (private.kenya_today() + interval '6 months')::date,
     'Launch partner rate.', now(), now(), (select id from auth.users where email = 'owner@topgear.test'));

  -- Rows are stored as the app saves them: { json: <the store's saved value> },
  -- on the learner's own track (a school track copies the board when paid).
  insert into public.learner_progress (user_id, track_id, store, data, version)
  select u.id, private.ensure_own_track(u.id), 'streak',
         '{"json": {"days": 3, "best": 3, "lastDay": "2026-11-24"}}'::jsonb, 1
    from auth.users as u where u.email in ('amina@learner.test', 'brian@learner.test');
  insert into public.learner_progress (user_id, track_id, store, data, version)
  select u.id, private.ensure_own_track(u.id), 'board',
         '{"json": {"state": {"learned": ["lv:first-drive", "lv:board-roads", "lv:kerbs", "lv:stops", "lv:parking-zone"]}, "version": 1}}'::jsonb, 1
    from auth.users as u where u.email = 'amina@learner.test';

  -- Amina paid through Heltz: a settled school pass, as the webhook leaves it
  -- (25% of KES 700 to DriveRush).
  insert into public.payments (payer_user_id, school_id, branch_id, plan_id, amount_kes,
                               driverush_share_kes, school_share_kes, deal_percent, provider, provider_ref)
  select u.id, v_heltz, v_cbd, p.id, 700, 175, 525, 25, 'paystack', 'dr_local_amina'
    from auth.users as u, public.plans as p
   where u.email = 'amina@learner.test' and p.code = 'school_pass';
  perform private.settle_payment('dr_local_amina', 700, 10.50, '{"seed": true}'::jsonb);

  -- The invites above were the owners' own (the audit trail and the roster
  -- say who added each).
  update public.school_student_links as l
     set added_by = m.user_id
    from public.school_members as m
   where m.school_id = l.school_id and m.role = 'owner' and l.added_by is null;

  -- Dan invited two friends with his link (owner, 2026-12-03): both made
  -- an account through it (claim_referral does this on the site); Fatma's
  -- payment below earns him 7 free days, after his own pass.
  update public.profiles
     set referred_by = v_dan, referred_at = now()
   where email in ('esther@learner.test', 'fatma@learner.test');

  -- Fatma found Top Gear on her own and paid with its code: no invite, so
  -- the link is made as she pays ("Joined by themselves"), and she paid the
  -- KES 200 self-enrolment fee on top of its KES 600 (owner, 2026-12-05):
  -- DriveRush its 20% (KES 120) and 194 of the fee, Top Gear 480 and 6.
  insert into public.payments (payer_user_id, school_id, branch_id, plan_id, amount_kes,
                               driverush_share_kes, school_share_kes, self_enrol_fee_kes,
                               self_enrol_cover_kes, deal_percent, provider, provider_ref)
  select u.id, v_topgear, v_thika, p.id, 800, 314, 486, 200, 6, 20, 'paystack', 'dr_local_fatma'
    from auth.users as u, public.plans as p
   where u.email = 'fatma@learner.test' and p.code = 'school_pass';
  perform private.settle_payment('dr_local_fatma', 800, 13.50, '{"seed": true}'::jsonb);

  -- Notification emails and jobs (owner, 2026-11-30): the queue, the minute
  -- and daily jobs, and where the local stack serves the Edge Function
  -- (`supabase start` runs it; the database reaches the API through the
  -- host). The secrets are local ones: supabase/functions/.env has the same.
  -- The stand-in Paystack's banks (e2e/support/fake-paystack.ts, GET
  -- /bank) for the bank forms; hosted, the payments function's daily job
  -- fills public.paystack_banks from Paystack itself.
  insert into public.paystack_banks (code, name)
  values ('68', 'Equity Bank'), ('01', 'KCB Bank'), ('57', 'I & M Bank Kenya Ltd')
  on conflict (code) do update set name = excluded.name;

  perform private.setup_jobs();
  perform private.set_job_secret('functions_url', 'http://host.docker.internal:54721/functions/v1');
  perform private.set_job_secret('notification_emails_secret', 'local-notification-emails-secret');
  perform private.set_job_secret('payment_jobs_secret', 'local-payment-jobs-secret');
end;
$$;
