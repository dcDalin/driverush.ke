-- ===================================================
-- pgTAP: learner invites (owner, 2026-12-03)
-- ===================================================
-- Every account has an 8-character invite code from the no-look-alike
-- alphabet, unique and never changed. A friend's invite is recorded once,
-- on a new account only (24 hours), never on the inviter themselves or
-- someone they invited, and a learner cannot write it directly. A friend's
-- settled payment (never a pending or failed one) earns the inviter 7 days
-- on their own track, once per friend: after a running pass, or from now. A
-- refund takes it back (not started: cancelled; running: ends now). The
-- rewards are append-only and read only by the inviter and staff; the
-- learner's read never shows an email or an id; the staff numbers are
-- staff's alone.
--
-- Everything runs in one rolled-back transaction; now() is fixed in it.
-- ===================================================
begin;

select plan(51);

-- People: inviters and friends (usernames wanjiku_<n> and so on).
create temp table p as
select tests.make_persona('wanjiku') as inviter,
       tests.make_persona('otieno') as friend,
       tests.make_persona('akinyi') as oldie,
       tests.make_persona('baraka') as passer,
       tests.make_persona('chebet') as passer_friend,
       tests.make_persona('kamau') as runner,
       tests.make_persona('njeri') as runner_friend,
       tests.make_persona('staffer', 'driverush_admin') as staff;
create function pg_temp.p(k text) returns uuid language sql as $$
  select (to_jsonb(p) ->> k)::uuid from p
$$;
create function pg_temp.username(p_user uuid) returns text language sql as $$
  select username::text from public.profiles where id = p_user
$$;
create function pg_temp.code(p_user uuid) returns text language sql as $$
  select invite_code from public.profiles where id = p_user
$$;

-- Claims as that person; 'ok', or the token the database raised.
create function pg_temp.claim(p_who uuid, p_code text) returns text language plpgsql as $$
begin
  begin
    perform tests.become(p_who::text);
    perform public.claim_referral(p_code);
    perform tests.unbecome();
    return 'ok';
  exception when others then
    return sqlerrm;
  end;
end;
$$;

-- An own pass bought by p_user, as the webhook leaves it; returns its reference.
create function pg_temp.pay(p_user uuid, p_settle boolean default true) returns text language plpgsql as $$
declare
  v_ref text := 'dr_' || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes,
                               school_share_kes, provider, provider_ref)
  select p_user, pl.id, pl.price_kes, pl.price_kes, 0, 'paystack', v_ref
    from public.plans as pl where pl.code = 'learner_pass';
  if p_settle then
    perform private.settle_payment(v_ref, (select price_kes from public.plans where code = 'learner_pass'), 15, '{}'::jsonb);
  end if;
  return v_ref;
end;
$$;

create function pg_temp.reward_of(p_friend uuid) returns public.referral_rewards language sql as $$
  select * from public.referral_rewards where friend_id = p_friend
$$;

-- ── Codes ──────────────────────────────────────────────────────────────
select matches(pg_temp.code(pg_temp.p('inviter')), '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$',
  'a new account gets an 8-character code from the alphabet');
select is(private.invite_code_alphabet(), '23456789ABCDEFGHJKMNPQRSTUVWXYZ',
  'the alphabet is the app''s INVITE_ALPHABET: no 0, O, 1, I or L');
select is((select count(*) from (select private.new_invite_code() as c from generate_series(1, 400)) as x
            where c !~ '^[2-9A-HJKMNP-Z]{8}$'), 0::bigint,
  '400 new codes are all 8 characters with no look-alikes');
select col_is_unique('public', 'profiles', array['invite_code'], 'invite codes are unique');
select is((select count(*) from public.profiles where invite_code is null), 0::bigint,
  'every profile has a code (the demo seed''s too)');
select throws_ok(format($$update public.profiles set invite_code = 'ZZZZZZZZ' where id = %L$$, pg_temp.p('inviter')),
  'P0001', 'invite_code_immutable', 'a code is never changed');

-- ── Recording who invited a new account ────────────────────────────────
update auth.users set created_at = now() - interval '2 days' where id = pg_temp.p('oldie');

select is(pg_temp.claim(pg_temp.p('friend'), 'ZZZZ2222'), 'invite_unknown', 'a code no one has is refused');
select is(pg_temp.claim(pg_temp.p('inviter'), pg_temp.code(pg_temp.p('inviter'))), 'invite_self',
  'nobody invites themselves');
select is(pg_temp.claim(pg_temp.p('oldie'), pg_temp.code(pg_temp.p('inviter'))), 'invite_too_late',
  'an account older than a day is not recorded as invited');
select is(pg_temp.claim(pg_temp.p('friend'), '  ' || lower(pg_temp.code(pg_temp.p('inviter'))) || ' '), 'ok',
  'a new account records its friend''s code (any case, spaces trimmed)');
select is((select referred_by from public.profiles where id = pg_temp.p('friend')), pg_temp.p('inviter'),
  'the friend''s profile says who invited them');
select is(pg_temp.claim(pg_temp.p('friend'), pg_temp.code(pg_temp.p('inviter'))), 'ok',
  'the same code again answers again');
select is(pg_temp.claim(pg_temp.p('friend'), pg_temp.code(pg_temp.p('runner'))), 'invite_already',
  'another code after one was recorded is refused');
select is(pg_temp.claim(pg_temp.p('inviter'), pg_temp.code(pg_temp.p('friend'))), 'invite_self',
  'nobody records the friend they invited as their own inviter');
select is(tests.value_as(pg_temp.p('friend')::text,
            format('select public.claim_referral(%L)', pg_temp.code(pg_temp.p('inviter')))), pg_temp.username(pg_temp.p('inviter')),
  'the claim answers with the inviter''s name as the leaderboards show it');
select is(tests.sqlstate_as(pg_temp.p('passer')::text,
            format('update public.profiles set referred_by = %L where id = %L', pg_temp.p('inviter'), pg_temp.p('passer'))),
  '42501', 'a learner cannot write who invited them directly');
select throws_ok(format('update public.profiles set referred_by = %L where id = %L', pg_temp.p('runner'), pg_temp.p('friend')),
  'P0001', 'invite_already', 'who invited an account is never changed');
select throws_ok(format('update public.profiles set referred_by = id, referred_at = now() where id = %L', pg_temp.p('passer')),
  'P0001', 'invite_self', 'an account is never its own inviter');

-- ── The reward: a settled payment, once per friend ─────────────────────
select pg_temp.pay(pg_temp.p('friend'), false);
select is((select count(*) from public.referral_rewards where friend_id = pg_temp.p('friend')), 0::bigint,
  'a payment only started earns nothing');
create temp table refs as select pg_temp.pay(pg_temp.p('friend'), false) as failed_ref;
select private.fail_payment((select failed_ref from refs), '{}'::jsonb);
select is((select count(*) from public.referral_rewards where friend_id = pg_temp.p('friend')), 0::bigint,
  'a failed payment earns nothing');

alter table refs add column paid_ref text;
update refs set paid_ref = pg_temp.pay(pg_temp.p('friend'));
select is((select count(*) from public.referral_rewards where friend_id = pg_temp.p('friend')), 1::bigint,
  'the friend''s settled payment earns one reward');
select is((pg_temp.reward_of(pg_temp.p('friend'))).inviter_id, pg_temp.p('inviter'), 'for the one who invited them');
select is((pg_temp.reward_of(pg_temp.p('friend'))).days, 7, 'of 7 days');
select is((select s.source || ' ' || (s.ends_at - s.starts_at)::text || ' ' || (t.school_id is null)::text
             from public.learner_subscriptions as s join public.learner_tracks as t on t.id = s.track_id
            where s.id = (pg_temp.reward_of(pg_temp.p('friend'))).subscription_id),
  'referral 7 days true', 'as a 7-day pass on the inviter''s own track');
select is(tests.value_as(pg_temp.p('inviter')::text, 'select full_access from public.my_entitlement()'), 'true',
  'an inviter with no pass has the full course at once');
select is((select params ->> 'friend' from public.notifications
            where recipient_id = pg_temp.p('inviter') and kind = 'referral_rewarded'), pg_temp.username(pg_temp.p('friend')),
  'the inviter is told, with the friend''s name');

select private.settle_payment((select paid_ref from refs), 1200, 15, '{}'::jsonb);
select pg_temp.pay(pg_temp.p('friend'));
select is((select count(*) from public.referral_rewards where friend_id = pg_temp.p('friend')), 1::bigint,
  'settling again or a second pass earns nothing more');

-- A running pass is extended: the 7 days start where it ends.
insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
select pg_temp.p('runner'), private.ensure_own_track(pg_temp.p('runner')), pl.id,
       now() - interval '10 days', now() + interval '50 days', 'grant'
  from public.plans as pl where pl.code = 'learner_pass';
update public.profiles set referred_by = pg_temp.p('runner'), referred_at = now()
 where id = pg_temp.p('runner_friend');
select pg_temp.pay(pg_temp.p('runner_friend'));
select is(private.track_pass_ends_at(private.ensure_own_track(pg_temp.p('runner'))), now() + interval '57 days',
  'a running own pass is extended by 7 days');
select is((select starts_at from public.learner_subscriptions
            where id = (pg_temp.reward_of(pg_temp.p('runner_friend'))).subscription_id), now() + interval '50 days',
  'the free days start where the running pass ends');

-- No inviter, no reward.
select pg_temp.pay(pg_temp.p('passer'));
select is((select count(*) from public.referral_rewards where friend_id = pg_temp.p('passer')), 0::bigint,
  'a learner nobody invited earns no one anything');

-- ── What the learner reads ─────────────────────────────────────────────
select is(tests.value_as(pg_temp.p('inviter')::text,
            'select format(''%s %s %s'', friends_joined, friends_paid, days_earned) from public.my_referrals()'),
  '1 1 7', 'my_referrals: one friend joined, one paid, 7 days');
select is(tests.value_as(pg_temp.p('inviter')::text, 'select friends::text from public.my_referrals()') ~ '@', false,
  'my_referrals never shows an email');
select is(tests.value_as(pg_temp.p('inviter')::text,
            'select (select string_agg(k, '','' order by k) from jsonb_object_keys(friends -> 0) as k) from public.my_referrals()'),
  'joined_at,name,paid_at', 'each friend is a name and two dates, no id');
select is(tests.value_as(pg_temp.p('inviter')::text, 'select friends -> 0 ->> ''name'' from public.my_referrals()'),
  pg_temp.username(pg_temp.p('friend')), 'a friend is shown by their username');
update public.profiles set is_private = true where id = pg_temp.p('friend');
select is(tests.value_as(pg_temp.p('inviter')::text, 'select friends -> 0 ->> ''name'' from public.my_referrals()'),
  'o****', 'a private friend is masked (owner, 2026-12-04)');
update public.profiles set is_private = false where id = pg_temp.p('friend');
select is(tests.value_as(pg_temp.p('inviter')::text, 'select invite_code from public.my_referrals()'),
  pg_temp.code(pg_temp.p('inviter')), 'my_referrals gives the learner their own code');

-- ── Who reads the rewards ──────────────────────────────────────────────
select is(tests.value_as(pg_temp.p('inviter')::text, 'select count(*) from public.referral_rewards'), '1',
  'the inviter reads their own reward only');
select is(tests.value_as(pg_temp.p('friend')::text, 'select count(*) from public.referral_rewards'), '0',
  'the friend reads none');
select is(tests.value_as(pg_temp.p('staff')::text, 'select count(*) >= 2 from public.referral_rewards'), 'true',
  'staff read every reward');
select is(tests.sqlstate_as('anon', 'select count(*) from public.referral_rewards'), '42501',
  'a guest reads none');
select is(tests.sqlstate_as(pg_temp.p('inviter')::text,
            format('update public.referral_rewards set days = 60 where inviter_id = %L', pg_temp.p('inviter'))),
  '42501', 'no client writes a reward');
select throws_ok(format('update public.referral_rewards set days = 9 where friend_id = %L', pg_temp.p('friend')),
  'P0001', 'reward_immutable', 'a reward is never changed');
select throws_ok(format('delete from public.referral_rewards where friend_id = %L', pg_temp.p('friend')),
  'P0001', 'reward_immutable', 'a reward is never removed while its inviter has an account');
select is(tests.value_as(pg_temp.p('staff')::text, 'select joined >= 2 and paid >= 2 and days_granted >= 14 from public.admin_referral_stats(30)'),
  'true', 'staff read the numbers: friends joined and paid, days granted');

-- ── A refund takes it back ─────────────────────────────────────────────
select private.refund_payment((select paid_ref from refs), '{}'::jsonb);
select is((pg_temp.reward_of(pg_temp.p('friend'))).reason, 'refunded', 'the refunded payment''s reward is reversed');
select is((select status::text from public.learner_subscriptions
            where id = (pg_temp.reward_of(pg_temp.p('friend'))).subscription_id), 'cancelled',
  'days not used yet are cancelled');
select is(tests.value_as(pg_temp.p('inviter')::text, 'select days_earned from public.my_referrals()'), '0',
  'and no longer count as earned');
select private.refund_payment((select paid_ref from refs), '{}'::jsonb);
select is((select count(*) from public.referral_rewards where friend_id = pg_temp.p('friend') and reversed_at is not null),
  1::bigint, 'refunding twice changes nothing');

-- A reward already running ends now.
update public.learner_subscriptions set starts_at = now() - interval '1 day', ends_at = now() + interval '6 days'
 where id = (pg_temp.reward_of(pg_temp.p('runner_friend'))).subscription_id;
select private.refund_payment((select provider_ref from public.payments
                                where payer_user_id = pg_temp.p('runner_friend') and status = 'succeeded'), '{}'::jsonb);
select is((select ends_at from public.learner_subscriptions
            where id = (pg_temp.reward_of(pg_temp.p('runner_friend'))).subscription_id), now(),
  'running free days end at the refund');

-- ── Accounts removed ───────────────────────────────────────────────────
delete from auth.users where id = pg_temp.p('runner_friend');
select is((select count(*) from public.referral_rewards where inviter_id = pg_temp.p('runner') and friend_id is null),
  1::bigint, 'a friend''s account removed leaves the inviter''s reward');
delete from auth.users where id = pg_temp.p('inviter');
select is((select referred_by from public.profiles where id = pg_temp.p('friend')), null::uuid,
  'an inviter''s account removed: the friend is no longer marked invited, and its rewards go with it');

select * from finish();
rollback;
