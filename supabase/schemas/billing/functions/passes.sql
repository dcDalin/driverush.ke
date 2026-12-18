-- ===================================================
-- FUNCTIONS: a learner buys a pass (Paystack)
-- ===================================================
-- Owner, 2026-11-25. Three plans on sale (reference rows in
-- migrations/*_reference_plans.sql; every pass is a calendar month or
-- three, owner 2026-12-06):
--   learner_pass       a month, all to DriveRush: the price the su set, or
--                      the su's live price offer (pricing.sql,
--                      private.current_price), such as KES 10 at launch
--   learner_pass_3m    three months, the same way
--   school_pass        the school's own price for a month, no ceiling (owner,
--                      2026-11-26); DriveRush keeps the school's deal, a
--                      percentage of that price (owner, 2026-12-06: 10% to
--                      50%, set by staff, private.deal_percent, rounded down
--                      to the shilling by private.deal_cut_kes), the rest
--                      settles to the school's bank (Paystack subaccount),
--                      which pays Paystack's fee. The price is at least
--                      limits.min_school_price_kes (KES 100),
--                      private.school_min_price(school)
-- The 30-day extension is gone (owner, 2026-12-06).
--
-- Every pass belongs to one of the learner's tracks (owner, 2026-11-30): an
-- own pass to their own track, a school pass to their track for that school
-- (made at the first payment, as a copy of the progress they were on).
-- Passes on different tracks run in parallel. One pass at a time per track
-- (owner, 2026-12-06): no buying again while time runs on that track (a
-- pass, free time or a referral's days); they renew once it ends. Paying a
-- school's pass is how a learner joins it.
--
-- The flow: start_pass_checkout (learner session) writes a pending payment
-- with the amounts fixed; the server sends the learner to Paystack with our
-- reference; the webhook or the return page asks Paystack how it ended and
-- calls settle_payment or fail_payment (service role). Settling is
-- idempotent, so both may call it.

-- A school's pass offer, from the code the school handed out. Only a school
-- that can take payments answers (public, its payments set up). With it, the
-- self-enrolment fee the caller would pay on top of the price (none if the
-- school invited or enrolled them; self_enrolment.sql).
--
-- Access:  authenticated (any signed-in learner)
-- Guard:   public (a school's public price and branch names, nothing else)
-- Callers: /pass (server, learner session)
create or replace function private.pass_school_by_code(p_code text)
returns table (
  school_id uuid,
  school_name text,
  school_slug text,
  price_kes integer,
  driverush_percent integer,
  branches jsonb,
  self_enrol_fee_kes integer,
  logo text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.slug, ps.price_kes, private.deal_percent(s.id),
         coalesce((
           select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'town', b.town) order by b.name)
             from public.school_branches as b
            where b.school_id = s.id and b.is_active
         ), '[]'::jsonb),
         private.self_enrol_fee_for(s.id, auth.uid(), private.my_confirmed_email()),
         (select p.logo ->> 'path' from public.school_profiles as p where p.school_id = s.id)
    from public.school_payment_settings as ps
    join public.schools as s on s.id = ps.school_id and s.status = 'active'
   where ps.code = upper(btrim(p_code))::extensions.citext
     and ps.is_active
     and ps.paystack_subaccount_code is not null
     and private.is_active_school(s.id);
$$;

-- The schools the caller can pay through without typing a code: the
-- schools waiting for them (invites not declined or lapsed) and the schools
-- they are enrolled with (to renew), each with its price, the branch, and
-- the learner's track for that school if they have one, and the
-- self-enrolment fee a renewal carries (a learner who joined by themselves
-- and was not enrolled by the school since). Only schools that are public
-- and can take payments.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: /pass (server, learner session)
create or replace function private.my_pass_offers()
returns table (
  school_id uuid,
  school_name text,
  code text,
  price_kes integer,
  driverush_percent integer,
  branch_id uuid,
  branch_name text,
  linked boolean,
  link_id uuid,
  track_id uuid,
  track_ends_at timestamptz,
  self_enrol_fee_kes integer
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
    select s.id, s.name, ps.code::text, ps.price_kes, private.deal_percent(s.id), b.id, b.name,
           l.status = 'active', l.id, t.id,
           case when t.id is not null then private.track_pass_ends_at(t.id) end,
           private.self_enrol_fee_for(s.id, v_uid, private.my_confirmed_email())
      from public.school_student_links as l
      join public.schools as s on s.id = l.school_id and s.status = 'active'
      join public.school_payment_settings as ps
        on ps.school_id = s.id and ps.is_active and ps.paystack_subaccount_code is not null
      join public.school_branches as b on b.id = l.branch_id
      left join public.learner_tracks as t on t.user_id = v_uid and t.school_id = s.id
     where private.is_active_school(s.id)
       and ((l.status = 'pending' and l.expires_at > now()
             and (l.user_id = v_uid or (l.user_id is null and l.email = private.my_confirmed_email()))
             and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id))
            or (l.user_id = v_uid and l.status = 'active'))
     order by l.status = 'active' desc, s.name;
end;
$$;

-- Starts a payment for the caller: a pending row with the amount and both
-- shares worked out here, never by the client. A school pass goes to the
-- school of the learner's invite or enrolment p_link_id, or of p_school_code;
-- its branch is p_branch_id (the learner picked it; optional, owner
-- 2026-12-05), else the link's branch, else the school's first open branch
-- (oldest, then by name), which the school sees was assigned and can move
-- them from. The school must be public and take payments, and take new
-- students: one whose owner has not accepted its deal in force sells only
-- to its own students (school_not_taking_students). A learner the school
-- did not bring pays the self-enrolment fee on top (self_enrolment.sql). An
-- own pass costs its price now (private.current_price: the su's live offer,
-- else the list price). The pass's length and list price are fixed on the
-- payment too. Refused (pass_running) while time still runs on the track the
-- pass would go on: one pass at a time per track (owner, 2026-12-06). A call that matches a try of the last 30 minutes still
-- waiting (same pass, school, branch and amount) answers that try again,
-- with its checkout page; otherwise it is a new try with a new reference, at
-- most checkout_hourly_cap() an hour.
--
-- Access:  authenticated (the learner paying)
-- Guard:   self (the payment is the caller's own)
-- Callers: /pass action (server, learner session)
create or replace function private.start_pass_checkout(
  p_plan_code text,
  p_school_code text default null,
  p_branch_id uuid default null,
  p_link_id uuid default null
)
returns table (
  payment_id uuid,
  reference text,
  amount_kes integer,
  email text,
  school_id uuid,
  school_name text,
  checkout_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_again public.payments;
  v_email extensions.citext;
  v_plan public.plans;
  v_settings public.school_payment_settings;
  v_school public.schools;
  v_branch_id uuid;
  v_branch_picked boolean := false;
  v_link public.school_student_links;
  v_amount integer;
  v_share integer;
  v_percent integer;
  v_fee integer := 0;
  v_cover integer := 0;
  v_live integer := 0;
  v_live_percent integer;
  v_ref text := 'dr_' || replace(gen_random_uuid()::text, '-', '');
  v_payment_id uuid;
  v_list integer;
  v_offer uuid;
  v_track uuid;
  v_ends timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select u.email::extensions.citext into v_email
    from auth.users as u where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'email_unconfirmed' using errcode = 'P0001';
  end if;

  select * into v_plan from public.plans as p
   where p.code = p_plan_code and p.is_active and p.audience = 'learner'
     and (p.code = 'school_pass' or p.code = any (private.own_pass_codes()));
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  if v_plan.code = 'school_pass' then
    if p_link_id is not null then
      -- The learner's own invite (by confirmed email, not lapsed) or
      -- enrolment.
      select * into v_link from public.school_student_links as l
       where l.id = p_link_id
         and ((l.status = 'pending' and l.expires_at > now()
               and (l.user_id = v_uid or (l.user_id is null and l.email = v_email)))
              or (l.status = 'active' and l.user_id = v_uid));
      if v_link.id is null then
        raise exception 'bad_invite' using errcode = 'P0001';
      end if;
      select * into v_settings from public.school_payment_settings as ps
       where ps.school_id = v_link.school_id;
    elsif nullif(btrim(p_school_code), '') is not null then
      select * into v_settings from public.school_payment_settings as ps
       where ps.code = upper(btrim(p_school_code))::extensions.citext;
    end if;
    if v_settings.school_id is not null then
      select * into v_school from public.schools as s
       where s.id = v_settings.school_id and s.status = 'active';
    end if;
    -- Only a school that is public (its owner made it ready) and takes
    -- payments sells a pass: a learner never pays into a half-made school.
    if v_school.id is null or not v_settings.is_active
       or v_settings.paystack_subaccount_code is null
       or not private.is_active_school(v_school.id) then
      raise exception 'bad_code' using errcode = 'P0001';
    end if;
    -- A school whose owner has not accepted its deal in force takes no new
    -- students (owner, 2026-12-11): whoever is already its student renews,
    -- anyone else (an invite, the code, "Find my school") waits.
    if not private.school_deal_accepted(v_school.id)
       and not exists (select 1 from public.school_student_links as l
                        where l.school_id = v_school.id and l.user_id = v_uid
                          and l.status = 'active') then
      raise exception 'school_not_taking_students' using errcode = 'P0001';
    end if;

    if p_branch_id is not null then
      select b.id into v_branch_id from public.school_branches as b
       where b.id = p_branch_id and b.school_id = v_school.id and b.is_active;
      if v_branch_id is null then
        raise exception 'branch_inactive' using errcode = 'P0001';
      end if;
      v_branch_picked := true;
    else
      select l.branch_id into v_branch_id
        from public.school_student_links as l
        join public.school_branches as b on b.id = l.branch_id and b.is_active
       where l.school_id = v_school.id and l.email = v_email and l.status in ('active', 'pending')
       order by l.id = v_link.id desc nulls last, l.status = 'active' desc
       limit 1;
      -- No pick and no link (owner, 2026-12-05: the branch is optional):
      -- the school's first open branch. A public school has one.
      if v_branch_id is null then
        select b.id into v_branch_id from public.school_branches as b
         where b.school_id = v_school.id and b.is_active
         order by b.created_at, b.name
         limit 1;
      end if;
      if v_branch_id is null then
        raise exception 'branch_required' using errcode = 'P0001';
      end if;
    end if;

    v_amount := v_settings.price_kes;
    -- A school price under the floor (the su raised it since) is refused,
    -- not raised behind the learner's back: the school sets a new price.
    if v_amount < private.school_min_price(v_school.id) then
      raise exception 'price_below_min' using errcode = 'P0001';
    end if;
    -- DriveRush's cut is the school's deal in force today, a percentage of
    -- its price (owner, 2026-12-06), fixed on the payment now with the
    -- percentage it came from.
    v_percent := private.deal_percent(v_school.id);
    v_share := private.deal_cut_kes(v_school.id, v_amount);
    -- A school with live classes gives its live percentage more (owner,
    -- 2026-12-18; docs/live/economics.md), fixed here like the cut and
    -- part of DriveRush's share, so Paystack's exact transaction_charge
    -- carries it.
    v_live_percent := private.live_percent(v_school.id);
    v_live := private.live_cut_kes(v_school.id, v_amount);
    v_share := v_share + v_live;
    if v_share is null or v_share <= 0 or v_share >= v_amount then
      raise exception 'price_below_min' using errcode = 'P0001';
    end if;
    -- A learner the school did not bring pays the self-enrolment fee on top
    -- (owner, 2026-12-05): DriveRush's, less the part left with the school
    -- for Paystack's fee on it, so the school's part is untouched.
    v_fee := private.self_enrol_fee_for(v_school.id, v_uid, v_email);
    if v_fee > 0 then
      v_cover := private.self_enrol_cover();
      v_amount := v_amount + v_fee;
      v_share := v_share + v_fee - v_cover;
    end if;
  else
    select c.price_kes, c.list_price_kes, c.offer_id into v_amount, v_list, v_offer
      from private.current_price(v_plan.id) as c;
    v_share := v_amount;
  end if;

  -- One pass at a time per track (owner, 2026-12-06): the learner renews
  -- once what runs on that track has ended.
  select t.id into v_track from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id is not distinct from v_school.id;
  if v_track is not null then
    v_ends := private.track_pass_ends_at(v_track);
    if v_ends > now() then
      raise exception 'pass_running' using errcode = 'P0001',
        detail = to_char(v_ends at time zone 'Africa/Nairobi', 'YYYY-MM-DD"T"HH24:MI:SS');
    end if;
  end if;

  select * into v_again from public.payments as p
   where p.payer_user_id = v_uid and p.status = 'pending'
     and p.plan_id = v_plan.id and p.amount_kes = v_amount
     and p.school_id is not distinct from v_school.id
     and p.branch_id is not distinct from v_branch_id
     and p.branch_picked = v_branch_picked
     and p.checkout_url is not null
     and p.created_at > now() - interval '30 minutes'
   order by p.created_at desc
   limit 1;
  if v_again.id is not null then
    return query select v_again.id, v_again.provider_ref, v_amount, v_email::text,
                        v_school.id, v_school.name, v_again.checkout_url;
    return;
  end if;

  if (select count(*) from public.payments as p
       where p.payer_user_id = v_uid and p.created_at > now() - interval '1 hour')
     >= private.checkout_hourly_cap() then
    raise exception 'too_many_tries' using errcode = 'P0001';
  end if;

  insert into public.payments (
    payer_user_id, school_id, branch_id, plan_id, amount_kes,
    driverush_share_kes, school_share_kes, self_enrol_fee_kes, self_enrol_cover_kes, deal_percent,
    live_percent, live_share_kes,
    branch_picked, period, list_price_kes, price_offer_id, provider, provider_ref
  ) values (
    v_uid, v_school.id, v_branch_id, v_plan.id, v_amount,
    v_share, v_amount - v_share, v_fee, v_cover, v_percent,
    v_live_percent, v_live, v_branch_picked,
    v_plan.period, v_list, v_offer, 'paystack', v_ref
  )
  returning id into v_payment_id;

  return query select v_payment_id, v_ref, v_amount, v_email::text, v_school.id, v_school.name,
                      null::text;
end;
$$;

-- Paystack says the payment succeeded for this amount: mark it and add the
-- pass to its track (owner, 2026-11-30). A learner pass or extension goes on
-- the learner's own track; a school pass on their track for that school,
-- made now if it is the first, as a copy of the board progress they were on.
-- Checkout refuses a pass while one runs on its track, so it starts now;
-- should two checkouts both be paid (two tabs), the money is never refused:
-- the second starts when the first ends, and the su's audit trail says so
-- (settled_while_running). Other tracks are not touched. The pass runs for
-- the length fixed at checkout. A school pass enrols the learner with that school
-- (their invite, or a new enrolment). The new pass's track becomes the
-- chosen one. A learner a friend invited earns that friend 7 free days
-- (private.reward_referral, once per friend). Returns the pass. Settling
-- twice returns the same pass and changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /webhooks/paystack, /pass/done (server, after verifying with Paystack); the seed
create or replace function private.settle_payment(
  p_reference text,
  p_amount_kes integer,
  p_fee_kes numeric,
  p_raw jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_plan public.plans;
  v_sub_id uuid;
  v_track_id uuid;
  v_from uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_email extensions.citext;
  v_link_id uuid;
begin
  select * into v_pay from public.payments
   where provider = 'paystack' and provider_ref = p_reference
   for update;
  if v_pay.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_pay.status = 'succeeded' then
    select id into v_sub_id from public.learner_subscriptions where payment_id = v_pay.id;
    return v_sub_id;
  end if;
  if v_pay.status = 'refunded' then
    raise exception 'refunded' using errcode = 'P0001';
  end if;
  if p_amount_kes is distinct from v_pay.amount_kes then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;
  if v_pay.payer_user_id is null then
    raise exception 'no_payer' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'succeeded', settled_at = now(), fee_kes = p_fee_kes, raw = p_raw
   where id = v_pay.id;

  select * into v_plan from public.plans where id = v_pay.plan_id;

  -- The pass's track.
  if v_pay.school_id is null then
    v_track_id := private.ensure_own_track(v_pay.payer_user_id);
  else
    select id into v_track_id from public.learner_tracks
     where user_id = v_pay.payer_user_id and school_id = v_pay.school_id
     for update;
    if v_track_id is null then
      v_from := coalesce(private.chosen_track_id(v_pay.payer_user_id),
                         private.ensure_own_track(v_pay.payer_user_id));
      insert into public.learner_tracks (user_id, school_id, copied_from)
      values (v_pay.payer_user_id, v_pay.school_id, v_from)
      returning id into v_track_id;
      perform private.copy_track_progress(v_from, v_track_id);
    end if;
  end if;

  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track_id and s.status = 'active' and s.ends_at > now();
  v_end := v_start + coalesce(v_pay.period, v_plan.period);
  if v_start > now() then
    perform private.platform_audit('settled_while_running', jsonb_build_object(
      'payment_id', v_pay.id, 'track_id', v_track_id, 'starts_at', v_start, 'ends_at', v_end),
      v_pay.payer_user_id, v_pay.payer_user_id);
  end if;

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source, payment_id)
  values (v_pay.payer_user_id, v_track_id, v_plan.id, v_start, v_end, 'payment', v_pay.id)
  returning id into v_sub_id;

  update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track_id;

  -- A school pass enrols the learner with that school.
  if v_pay.school_id is not null then
    select u.email::extensions.citext into v_email from auth.users as u where u.id = v_pay.payer_user_id;

    select id into v_link_id from public.school_student_links
     where school_id = v_pay.school_id and user_id = v_pay.payer_user_id
       and status = 'active';
    if v_link_id is not null then
      -- Already enrolled: a renewal (the audit trail says so; owner, 2026-11-30).
      perform private.audit(v_pay.school_id, 'pass_renewed',
        (select branch_id from public.school_student_links where id = v_link_id), v_link_id,
        p_subject_user_id => v_pay.payer_user_id,
        p_detail => jsonb_build_object('payment_id', v_pay.id, 'ends_at', v_end,
                      'price_kes', v_pay.amount_kes - v_pay.self_enrol_fee_kes,
                      'self_enrol_fee_kes', v_pay.self_enrol_fee_kes),
        p_actor => v_pay.payer_user_id, p_actor_role => 'learner');
    else
      select id into v_link_id from public.school_student_links
       where school_id = v_pay.school_id and email = v_email and status = 'pending'
       for update;
      if v_link_id is not null then
        update public.school_student_links
           set branch_id = coalesce(v_pay.branch_id, branch_id)
         where id = v_link_id;
        delete from public.school_invite_declines where link_id = v_link_id;
        perform private.activate_link(v_link_id, v_pay.payer_user_id);
      else
        if v_pay.branch_id is null then
          raise exception 'no_branch' using errcode = 'P0001';
        end if;
        -- No invite: they found the school and paid on their own (its code),
        -- with the self-enrolment fee checkout added. (An invite sent
        -- between checkout and now is taken up above: they paid the fee.)
        -- The school sees whether they picked their branch or were given
        -- its first one (owner, 2026-12-05).
        insert into public.school_student_links (school_id, branch_id, email, user_id, status, starts_at,
                                                 source, branch_choice)
        values (v_pay.school_id, v_pay.branch_id, v_email, v_pay.payer_user_id, 'active', now(),
                'school_code', case when v_pay.branch_picked then 'picked' else 'assigned' end::public.branch_choice)
        returning id into v_link_id;
      end if;
      perform private.audit(v_pay.school_id, 'learner_joined',
        (select branch_id from public.school_student_links where id = v_link_id), v_link_id,
        p_subject_user_id => v_pay.payer_user_id,
        p_detail => jsonb_build_object('payment_id', v_pay.id, 'ends_at', v_end,
                      'source', (select source from public.school_student_links where id = v_link_id),
                      'branch_choice', (select branch_choice from public.school_student_links where id = v_link_id),
                      'price_kes', v_pay.amount_kes - v_pay.self_enrol_fee_kes,
                      'self_enrol_fee_kes', v_pay.self_enrol_fee_kes),
        p_actor => v_pay.payer_user_id, p_actor_role => 'learner');
    end if;
  end if;

  -- A friend invited them (owner, 2026-12-03): their first pass earns the
  -- inviter 7 free days, once per friend (referrals/functions/referrals.sql).
  perform private.reward_referral(v_pay.id);

  return v_sub_id;
end;
$$;

-- Paystack says the payment did not go through (or the learner gave up).
-- A settled payment is never failed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /webhooks/paystack, /pass/done (server, after verifying with Paystack)
create or replace function private.fail_payment(p_reference text, p_raw jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.payments where provider = 'paystack' and provider_ref = p_reference) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.payments
     set status = 'failed', raw = p_raw
   where provider = 'paystack' and provider_ref = p_reference and status = 'pending';
end;
$$;

-- Money went back to the learner (refunded in the Paystack dashboard): the
-- payment is refunded and its pass stops counting (its track turns
-- read-only if no other pass runs on it). The enrolment stays, so the school
-- sees the pass ended. A referral reward the payment earned is reversed
-- (private.reverse_referral). Refunding twice changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /webhooks/paystack (server)
create or replace function private.refund_payment(p_reference text, p_raw jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
begin
  select * into v_pay from public.payments
   where provider = 'paystack' and provider_ref = p_reference
   for update;
  if v_pay.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_pay.status = 'refunded' then
    return;
  end if;
  if v_pay.status <> 'succeeded' then
    raise exception 'not_settled' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'refunded', raw = coalesce(v_pay.raw, '{}'::jsonb) || jsonb_build_object('refund', p_raw)
   where id = v_pay.id;
  update public.learner_subscriptions
     set status = 'cancelled'
   where payment_id = v_pay.id;
  -- The free days it earned the friend who invited them come back off.
  perform private.reverse_referral(v_pay.id, 'refunded');
end;
$$;

-- Access:  authenticated (any signed-in learner)
-- Guard:   public (the private body returns only a school's public offer)
-- Callers: /pass (server, learner session)
create or replace function public.pass_school_by_code(p_code text)
returns table (
  school_id uuid,
  school_name text,
  school_slug text,
  price_kes integer,
  driverush_percent integer,
  branches jsonb,
  self_enrol_fee_kes integer,
  logo text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.pass_school_by_code(p_code);
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: /pass (server, learner session)
create or replace function public.my_pass_offers()
returns table (
  school_id uuid,
  school_name text,
  code text,
  price_kes integer,
  driverush_percent integer,
  branch_id uuid,
  branch_name text,
  linked boolean,
  link_id uuid,
  track_id uuid,
  track_ends_at timestamptz,
  self_enrol_fee_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_pass_offers();
$$;

-- Access:  authenticated (the learner paying)
-- Guard:   self (the private body writes only the caller's own payment)
-- Callers: /pass action (server, learner session)
create or replace function public.start_pass_checkout(
  p_plan_code text,
  p_school_code text default null,
  p_branch_id uuid default null,
  p_link_id uuid default null
)
returns table (
  payment_id uuid,
  reference text,
  amount_kes integer,
  email text,
  school_id uuid,
  school_name text,
  checkout_url text
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.start_pass_checkout(p_plan_code, p_school_code, p_branch_id, p_link_id);
$$;

revoke all on function private.pass_school_by_code(text) from public;
revoke all on function public.pass_school_by_code(text) from public;
-- The payment flow reaches these through the Data API, which shows only
-- schema public: same-named wrappers, executable by the service role alone.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/webhook, /confirm, /jobs); the seed
create or replace function public.settle_payment(
  p_reference text,
  p_amount_kes integer,
  p_fee_kes numeric,
  p_raw jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.settle_payment(p_reference, p_amount_kes, p_fee_kes, p_raw);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/webhook, /confirm, /jobs, /checkout)
create or replace function public.fail_payment(p_reference text, p_raw jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.fail_payment(p_reference, p_raw);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/webhook)
create or replace function public.refund_payment(p_reference text, p_raw jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.refund_payment(p_reference, p_raw);
$$;

revoke all on function private.my_pass_offers() from public;
revoke all on function public.my_pass_offers() from public;
grant execute on function private.my_pass_offers() to service_role;
grant execute on function public.my_pass_offers() to service_role;
revoke all on function private.start_pass_checkout(text, text, uuid, uuid) from public;
revoke all on function public.start_pass_checkout(text, text, uuid, uuid) from public;
revoke all on function private.settle_payment(text, integer, numeric, jsonb) from public;
revoke all on function private.fail_payment(text, jsonb) from public;
revoke all on function private.refund_payment(text, jsonb) from public;
grant execute on function private.pass_school_by_code(text) to service_role;
grant execute on function public.pass_school_by_code(text) to service_role;
grant execute on function private.start_pass_checkout(text, text, uuid, uuid) to service_role;
grant execute on function public.start_pass_checkout(text, text, uuid, uuid) to service_role;
grant execute on function private.settle_payment(text, integer, numeric, jsonb) to service_role;
revoke all on function public.settle_payment(text, integer, numeric, jsonb) from public;
revoke all on function public.fail_payment(text, jsonb) from public;
revoke all on function public.refund_payment(text, jsonb) from public;
grant execute on function public.settle_payment(text, integer, numeric, jsonb) to service_role;
grant execute on function public.fail_payment(text, jsonb) to service_role;
grant execute on function public.refund_payment(text, jsonb) to service_role;
grant execute on function private.fail_payment(text, jsonb) to service_role;
grant execute on function private.refund_payment(text, jsonb) to service_role;

comment on function private.pass_school_by_code(text) is
  'A school''s pass offer (name, price, active branches) from its code, if it can take payments.';
comment on function public.pass_school_by_code(text) is
  'A school''s pass offer (name, price, active branches) from its code, if it can take payments.';
comment on function private.my_pass_offers() is
  'Learner: the schools waiting for them or that they are enrolled with, taking payments, with price, branch and track.';
comment on function public.my_pass_offers() is
  'Learner: the schools waiting for them or that they are enrolled with, taking payments, with price, branch and track.';
comment on function private.start_pass_checkout(text, text, uuid, uuid) is
  'Learner: a pending payment for a pass, amounts and shares worked out here; returns our Paystack reference.';
comment on function public.start_pass_checkout(text, text, uuid, uuid) is
  'Learner: a pending payment for a pass, amounts and shares worked out here; returns our Paystack reference.';
comment on function private.settle_payment(text, integer, numeric, jsonb) is
  'Payment flow: marks a verified payment paid, adds the pass to its track and enrols a school pass''s learner. Idempotent.';
comment on function public.settle_payment(text, integer, numeric, jsonb) is
  'Payment flow: marks a verified payment paid, adds the pass to its track and enrols a school pass''s learner. Idempotent.';
comment on function public.fail_payment(text, jsonb) is
  'Payment flow: marks a pending payment failed.';
comment on function public.refund_payment(text, jsonb) is
  'Payment flow: marks a payment refunded and cancels its pass. Idempotent.';
comment on function private.fail_payment(text, jsonb) is
  'Payment flow: marks a pending payment failed.';
comment on function private.refund_payment(text, jsonb) is
  'Payment flow: marks a payment refunded and cancels its pass. Idempotent.';
