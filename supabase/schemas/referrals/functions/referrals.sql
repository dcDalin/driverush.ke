-- ===================================================
-- FUNCTIONS: learner invites (referrals; owner, 2026-12-03)
-- ===================================================
-- Every learner has an invite link, driverush.ke/i/<invite_code>. A friend
-- who opens it and makes an account within a day is recorded as invited
-- (claim_referral, once). When that friend buys a pass (any pass: their own,
-- 30 more days, or a school's), the inviter earns 7 free days of the full
-- course on their own track (reward_referral, from settle_payment, once per
-- friend). A refund takes the days back (reverse_referral, from
-- refund_payment). Learners see their link, friends and days through
-- my_referrals; staff the numbers through admin_referral_stats. Never an
-- email: a friend is "Mark K." (their leaderboard name if they wrote one).
-- The guide is docs/invites.md.

-- Records who invited the signed-in learner, from the code of the link they
-- opened (the dr_ref cookie). Once only, and only on an account made in the
-- last 24 hours (private.referral_claim_window): an older account was not
-- brought by the link. Never the learner themselves, nor someone they
-- invited. The same code again answers again (idempotent); another code
-- after one was recorded is refused. Returns the inviter's name as the
-- leaderboards show it.
--
-- Access:  authenticated (the learner who opened the link)
-- Guard:   self (changes auth.uid()'s own profile only)
-- Callers: /api/me/referral (session, once after sign-in when the cookie is there)
create or replace function private.claim_referral(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_inviter public.profiles;
  v_created timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_inviter from public.profiles as p
   where p.invite_code = upper(btrim(coalesce(p_code, '')));
  if v_inviter.id is null then
    raise exception 'invite_unknown' using errcode = 'P0001';
  end if;
  select * into v_me from public.profiles as p where p.id = v_uid for update;
  if v_me.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_inviter.id = v_uid or v_inviter.referred_by = v_uid then
    raise exception 'invite_self' using errcode = 'P0001';
  end if;
  if v_me.referred_by is not null then
    if v_me.referred_by = v_inviter.id then
      return coalesce(private.shown_username(v_inviter.username::text, v_inviter.is_private), 'your friend');
    end if;
    raise exception 'invite_already' using errcode = 'P0001';
  end if;
  select coalesce(u.created_at, v_me.created_at) into v_created from auth.users as u where u.id = v_uid;
  if v_created is null or v_created < now() - private.referral_claim_window() then
    raise exception 'invite_too_late' using errcode = 'P0001';
  end if;

  update public.profiles
     set referred_by = v_inviter.id, referred_at = now()
   where id = v_uid;
  return coalesce(private.shown_username(v_inviter.username::text, v_inviter.is_private), 'your friend');
end;
$$;

-- Access:  authenticated (the learner who opened the link)
-- Guard:   self (the private body changes auth.uid()'s own profile only)
-- Callers: /api/me/referral (session)
create or replace function public.claim_referral(p_code text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.claim_referral(p_code);
$$;

-- A friend's payment settled: if someone invited them and they have earned
-- no one a reward yet, the inviter gets their free days (referral_reward_days,
-- 7) as a pass on their own track. It starts when the passes running on that
-- track end (a running pass is extended by 7 days), or now. If the track the
-- inviter chose has no pass running, their own track becomes the chosen one,
-- as a new pass does. The inviter is told (referral_rewarded). Returns the
-- reward, or null when there is none to give. Calling it again for the same
-- friend gives nothing more.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.settle_payment (the same transaction)
create or replace function private.reward_referral(p_payment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_friend public.profiles;
  v_days integer := private.referral_reward_days();
  v_track uuid;
  v_chosen uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_sub uuid;
  v_id uuid;
begin
  select * into v_pay from public.payments as p where p.id = p_payment_id;
  if v_pay.id is null or v_pay.status <> 'succeeded' or v_pay.payer_user_id is null then
    return null;
  end if;
  -- A pass bought at an offer price (the KES 10 launch month) earns no free
  -- days: a week is worth far more than the payment, so fake friends would
  -- pay for themselves.
  if v_pay.price_offer_id is not null then
    return null;
  end if;
  -- The friend's row, locked: two payments settling at once reward once.
  select * into v_friend from public.profiles as p where p.id = v_pay.payer_user_id for update;
  if v_friend.referred_by is null or v_friend.referred_by = v_friend.id then
    return null;
  end if;
  if exists (select 1 from public.referral_rewards as r where r.friend_id = v_friend.id) then
    return null;
  end if;

  v_track := private.ensure_own_track(v_friend.referred_by);
  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track and s.status = 'active' and s.ends_at > now();
  v_end := v_start + make_interval(days => v_days);

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select v_friend.referred_by, v_track, p.id, v_start, v_end, 'referral'
    from public.plans as p where p.code = 'referral_days'
  returning id into v_sub;
  if v_sub is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  insert into public.referral_rewards (inviter_id, friend_id, payment_id, subscription_id, days)
  values (v_friend.referred_by, v_friend.id, v_pay.id, v_sub, v_days)
  returning id into v_id;

  -- Free days are no use on a track that is not loaded: if the inviter's
  -- chosen track has no pass running, their own one is chosen.
  v_chosen := private.chosen_track_id(v_friend.referred_by);
  if v_chosen is distinct from v_track and not private.track_running(v_chosen) then
    update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track;
  end if;

  perform private.notify(v_friend.referred_by, 'referral_rewarded', null,
    jsonb_strip_nulls(jsonb_build_object(
      'friend', private.shown_username(v_friend.username::text, v_friend.is_private),
      'days', v_days, 'ends', private.track_pass_ends_at(v_track))),
    '/account/invites', 'referral:' || v_id::text, v_friend.id);
  return v_id;
end;
$$;

-- A friend's payment was refunded: its reward is marked reversed (with the
-- reason) and the days not yet used are taken back. A reward not started is
-- cancelled; one running ends now; one already over stays as it was. Returns
-- how many rewards were reversed. Reversing twice changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refund_payment (the same transaction)
create or replace function private.reverse_referral(p_payment_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward public.referral_rewards;
  v_sub public.learner_subscriptions;
  v_count integer := 0;
begin
  for v_reward in
    select * from public.referral_rewards as r
     where r.payment_id = p_payment_id and r.reversed_at is null
     for update
  loop
    update public.referral_rewards
       set reversed_at = now(), reason = left(coalesce(nullif(btrim(p_reason), ''), 'refunded'), 200)
     where id = v_reward.id;
    select * into v_sub from public.learner_subscriptions as s
     where s.id = v_reward.subscription_id
     for update;
    if v_sub.id is not null and v_sub.status = 'active' and v_sub.ends_at > now() then
      if v_sub.starts_at >= now() then
        update public.learner_subscriptions set status = 'cancelled' where id = v_sub.id;
      else
        update public.learner_subscriptions set ends_at = now() where id = v_sub.id;
      end if;
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- The signed-in learner's invites: their code, how many friends made an
-- account through it and how many bought a pass, the days earned (not taken
-- back), and each friend as the leaderboards name them ("Mark K.") with
-- when they joined and, once they paid, when the days were earned
-- (newest first). Never an email or an id.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: /account/invites, the invite nudges (session)
create or replace function private.my_referrals()
returns table (
  invite_code text,
  friends_joined integer,
  friends_paid integer,
  days_earned integer,
  friends jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    with f as (
      select coalesce(private.shown_username(p.username::text, p.is_private), 'A friend') as name,
             p.referred_at,
             case when r.reversed_at is null then r.granted_at end as paid_at,
             r.days
        from public.profiles as p
        left join public.referral_rewards as r on r.friend_id = p.id and r.inviter_id = v_uid
       where p.referred_by = v_uid
    )
    select me.invite_code,
           (select count(*) from f)::integer,
           (select count(*) from f where f.paid_at is not null)::integer,
           (select coalesce(sum(r.days), 0) from public.referral_rewards as r
             where r.inviter_id = v_uid and r.reversed_at is null)::integer,
           coalesce((select jsonb_agg(jsonb_build_object(
                               'name', f.name, 'joined_at', f.referred_at, 'paid_at', f.paid_at)
                             order by f.referred_at desc)
                       from (select * from f order by f.referred_at desc limit 200) as f), '[]'::jsonb)
      from public.profiles as me
     where me.id = v_uid;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: /account/invites, the invite nudges (session)
create or replace function public.my_referrals()
returns table (
  invite_code text,
  friends_joined integer,
  friends_paid integer,
  days_earned integer,
  friends jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_referrals();
$$;

-- How learner invites are doing over the last p_days days (1 to 366): the
-- accounts made through a friend's link, the friends who bought a pass and
-- the days that earned, rewards taken back by a refund, and how many
-- learners brought someone. Counts only.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console, Insights (session)
create or replace function private.admin_referral_stats(p_days integer default 30)
returns table (
  joined integer,
  paid integer,
  days_granted integer,
  reversed integer,
  inviters integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366));
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select (select count(*) from public.profiles as p
             where p.referred_by is not null and p.referred_at >= v_since)::integer,
           (select count(*) from public.referral_rewards as r
             where r.granted_at >= v_since and r.reversed_at is null)::integer,
           (select coalesce(sum(r.days), 0) from public.referral_rewards as r
             where r.granted_at >= v_since and r.reversed_at is null)::integer,
           (select count(*) from public.referral_rewards as r
             where r.reversed_at >= v_since)::integer,
           (select count(distinct p.referred_by) from public.profiles as p
             where p.referred_by is not null and p.referred_at >= v_since)::integer;
end;
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console, Insights (session)
create or replace function public.admin_referral_stats(p_days integer default 30)
returns table (
  joined integer,
  paid integer,
  days_granted integer,
  reversed integer,
  inviters integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_referral_stats(p_days);
$$;

revoke all on function private.claim_referral(text) from public;
revoke all on function public.claim_referral(text) from public;
revoke all on function private.reward_referral(uuid) from public;
revoke all on function private.reverse_referral(uuid, text) from public;
revoke all on function private.my_referrals() from public;
revoke all on function public.my_referrals() from public;
revoke all on function private.admin_referral_stats(integer) from public;
revoke all on function public.admin_referral_stats(integer) from public;
grant execute on function private.claim_referral(text) to service_role;
grant execute on function public.claim_referral(text) to service_role;
grant execute on function private.reward_referral(uuid) to service_role;
grant execute on function private.reverse_referral(uuid, text) to service_role;
grant execute on function private.my_referrals() to service_role;
grant execute on function public.my_referrals() to service_role;
grant execute on function private.admin_referral_stats(integer) to service_role;
grant execute on function public.admin_referral_stats(integer) to service_role;

comment on function private.claim_referral(text) is
  'Learner: records who invited them (the code of the link they opened), once, within 24 hours of sign-up; returns the inviter''s name.';
comment on function public.claim_referral(text) is
  'Learner: records who invited them (the code of the link they opened), once, within 24 hours of sign-up; returns the inviter''s name.';
comment on function private.reward_referral(uuid) is
  'Payment flow: a settled payment by an invited friend gives the inviter 7 free days on their own track, once per friend.';
comment on function private.reverse_referral(uuid, text) is
  'Payment flow: a refunded payment''s referral reward is reversed and its unused days taken back.';
comment on function private.my_referrals() is
  'Learner: their invite code, friends joined and paid, days earned, and each friend as "Mark K." (no emails).';
comment on function public.my_referrals() is
  'Learner: their invite code, friends joined and paid, days earned, and each friend as "Mark K." (no emails).';
comment on function private.admin_referral_stats(integer) is
  'Staff: learner invites over the last days: accounts made through a link, friends who paid, days granted, reversed, inviters.';
comment on function public.admin_referral_stats(integer) is
  'Staff: learner invites over the last days: accounts made through a link, friends who paid, days granted, reversed, inviters.';
