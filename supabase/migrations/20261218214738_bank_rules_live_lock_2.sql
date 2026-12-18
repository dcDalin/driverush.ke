SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.admin_allow_bank_change (
  p_school_id uuid,
  p_note      text
)
  RETURNS timestamp WITH time zone
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_until timestamptz;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_note is null or char_length(v_note) > 300 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools as s
                  where s.id = p_school_id and s.status in ('setup', 'active')) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_until := now() + make_interval(days => (select r.allow_days from private.bank_rules() as r));
  update public.school_payment_settings
     set bank_change_allowed_until = v_until, bank_change_allowed_by = auth.uid(),
         updated_by = auth.uid()
   where school_id = p_school_id;
  if not found then
    -- No bank was ever sent: nothing holds a send back.
    raise exception 'nothing_to_allow' using errcode = 'P0001';
  end if;
  perform private.audit(p_school_id, 'bank_change_allowed',
                        p_detail => jsonb_build_object('until', v_until, 'note', v_note));
  return v_until;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_subaccounts_to_verify()
  RETURNS TABLE (
    school_id   uuid,
    school_name text,
    code        text,
    role        text,
    bank_label  text,
    made_at     timestamp with time zone,
    checked_at  timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select s.id, s.name, sa.code,
           case when sa.code = ps.paystack_subaccount_code then 'live' else 'pending' end,
           case when sa.code = ps.paystack_subaccount_code then ps.bank_label else ps.pending_bank_label end,
           sa.made_at, sa.checked_at
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id
      join public.school_subaccounts as sa
        on sa.code in (ps.paystack_subaccount_code, ps.pending_subaccount_code)
     where sa.is_verified is distinct from true
       and sa.code !~ '^ACCT_(demo|local)_'
       and private.subaccount_is_current(sa.code)
       and s.status in ('setup', 'active')
     order by (sa.code = ps.paystack_subaccount_code) desc, sa.made_at;
end;
$function$;

CREATE OR REPLACE FUNCTION private.bank_rules (
  OUT keep_days integer,
  OUT max_sends integer,
  OUT window_days integer,
  OUT allow_days integer
)
  RETURNS record
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
  select 30, 3, 30, 7;
$function$;

CREATE OR REPLACE FUNCTION private.bank_rules_of (
  p_school_id uuid
)
  RETURNS TABLE (
    bank_live_since timestamp with time zone,
    keep_until      timestamp with time zone,
    sends_in_window integer,
    sends_left      integer,
    max_sends       integer,
    keep_days       integer,
    allowed_until   timestamp with time zone,
    blocked         text,
    next_send_at    timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_r record;
  v_ps public.school_payment_settings;
  v_sends integer;
  v_keep timestamptz;
  v_window_free timestamptz;
  v_allowed timestamptz;
  v_blocked text;
  v_next timestamptz;
begin
  select * into v_r from private.bank_rules();
  select * into v_ps from public.school_payment_settings as ps where ps.school_id = p_school_id;
  select count(*)::integer into v_sends
    from public.school_audit_events as e
   where e.school_id = p_school_id and e.action = 'bank_sent'
     and e.occurred_at > now() - make_interval(days => v_r.window_days);
  -- The 30 days hold only while that bank is the one being paid.
  if v_ps.paystack_subaccount_code is not null and v_ps.bank_live_since is not null
     and private.subaccount_is_current(v_ps.paystack_subaccount_code) then
    v_keep := v_ps.bank_live_since + make_interval(days => v_r.keep_days);
  end if;
  -- When the oldest send that fills the window leaves it.
  if v_sends >= v_r.max_sends then
    select e.occurred_at + make_interval(days => v_r.window_days) into v_window_free
      from public.school_audit_events as e
     where e.school_id = p_school_id and e.action = 'bank_sent'
       and e.occurred_at > now() - make_interval(days => v_r.window_days)
     order by e.occurred_at desc
     offset v_r.max_sends - 1 limit 1;
  end if;
  v_allowed := case when v_ps.bank_change_allowed_until > now() then v_ps.bank_change_allowed_until end;
  if v_allowed is null then
    if v_keep > now() then
      v_blocked := 'bank_too_soon';
    elsif v_sends >= v_r.max_sends then
      v_blocked := 'bank_limit';
    end if;
    if v_blocked is not null then
      v_next := greatest(coalesce(v_keep, now()), coalesce(v_window_free, now()));
    end if;
  end if;
  return query select
    v_ps.bank_live_since,
    v_keep,
    v_sends,
    greatest(v_r.max_sends - v_sends, 0),
    v_r.max_sends,
    v_r.keep_days,
    v_allowed,
    v_blocked,
    v_next;
end;
$function$;

CREATE OR REPLACE FUNCTION private.bank_send_blocked (
  p_school_id uuid
)
  RETURNS text
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select r.blocked from private.bank_rules_of(p_school_id) as r;
$function$;

CREATE OR REPLACE FUNCTION private.live_lock_days()
  RETURNS integer
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
  select 7;
$function$;

CREATE OR REPLACE FUNCTION private.live_locked_until (
  p_school_id uuid
)
  RETURNS timestamp WITH time zone
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_event record;
  v_started timestamptz;
  v_until timestamptz;
begin
  if private.live_percent(p_school_id) is null then
    return null;
  end if;
  -- The latest switch-on from off: when this run of live classes began.
  select e.occurred_at, coalesce((e.detail ->> 'by_owner')::boolean, false) as by_owner,
         (e.detail ->> 'deal_id')::uuid as deal_id
    into v_event
    from public.school_audit_events as e
   where e.school_id = p_school_id and e.action = 'live_set'
     and (e.detail ->> 'on')::boolean
     and e.detail ->> 'from_live_percent' is null
   order by e.occurred_at desc
   limit 1;
  if v_event.occurred_at is null then
    return null;
  end if;
  if v_event.by_owner then
    v_started := v_event.occurred_at;
  else
    -- The owner's first yes to a live deal from that switch-on on (staff may
    -- have changed the percentage before they answered).
    select min(d.acknowledged_at) into v_started
      from public.school_deals as d
     where d.school_id = p_school_id and d.live_percent is not null
       and d.acknowledged_at is not null
       and d.created_at >= (select x.created_at from public.school_deals as x where x.id = v_event.deal_id);
  end if;
  v_until := v_started + make_interval(days => private.live_lock_days());
  return case when v_until > now() then v_until end;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_bank_live()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if new.paystack_subaccount_code is not null
     and (tg_op = 'INSERT' or new.paystack_subaccount_code is distinct from old.paystack_subaccount_code) then
    new.bank_live_since := now();
    new.bank_change_allowed_until := null;
    new.bank_change_allowed_by := null;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.route_audit_event()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_school text;
  v_link public.school_student_links;
  v_student text;
  v_branch text;
  v_actor text;
  v_subject text;
  v_params jsonb;
  -- What a learner (or someone invited onto a team) is told: never who in
  -- the school did it, whose name may be their email (owner, 2026-12-01).
  v_learner_params jsonb;
  v_base text := '/school/' || new.school_id::text;
  v_dedupe text := 'ev:' || new.id::text;
  v_kind text;
  v_learner uuid;
  v_school_people public.school_role[] := array['owner', 'admin']::public.school_role[];
begin
  select s.name into v_school from public.schools as s where s.id = new.school_id;
  if new.student_link_id is not null then
    select * into v_link from public.school_student_links where id = new.student_link_id;
    v_student := coalesce(private.person_name(v_link.user_id), v_link.email::text);
  end if;
  select b.name into v_branch from public.school_branches as b where b.id = new.branch_id;
  v_actor := case when new.actor_role = 'staff' then 'DriveRush'
                  else private.person_name(new.actor_id) end;
  v_subject := coalesce(private.person_name(new.subject_user_id), new.detail ->> 'email');
  v_params := jsonb_strip_nulls(jsonb_build_object(
    'school', v_school, 'student', v_student, 'branch', v_branch, 'actor', v_actor,
    'admin', v_subject, 'ends', new.detail ->> 'ends_at',
    'price', (new.detail ->> 'price_kes')::integer, 'role', new.detail ->> 'role',
    'fee', nullif((new.detail ->> 'self_enrol_fee_kes')::integer, 0),
    -- A self-joined learner who left the branch: given the school's first.
    'assigned', nullif(new.detail ->> 'branch_choice' = 'assigned', false)));
  v_learner_params := v_params - 'actor';

  case new.action
    when 'student_invited' then
      perform private.notify(p.user_id, 'student_invited', new.school_id, v_params,
                             v_base || '/students?tab=manage',
                             coalesce('bulk:' || (new.detail ->> 'bulk'), v_dedupe),
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      -- A learner who already has an account with that email hears in the
      -- app too (they get the invite email in any case). Like the email, it
      -- opens the school's pay page (owner, 2026-12-11).
      select u.id into v_learner from auth.users as u
       where u.email::extensions.citext = v_link.email and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'school_invited_you', null, v_learner_params,
                             '/pass?invite=' || new.student_link_id::text,
                             'invite:' || new.student_link_id::text,
                             null, new.id, new.student_link_id);
    when 'learner_joined', 'pass_renewed' then
      v_kind := case when new.action = 'pass_renewed' then 'pass_renewed'
                     when new.detail ->> 'source' = 'school_code' then 'learner_self_joined'
                     else 'learner_joined' end;
      perform private.notify(p.user_id, v_kind, new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'pass_started', null, v_learner_params,
                             '/model-town-board/levels', v_dedupe, null, new.id, new.student_link_id);
    when 'student_enrolled' then
      -- A learner who joined by themselves, taken on as the school's own
      -- (owner, 2026-12-05): their next pass has no self-enrolment fee.
      perform private.notify(new.subject_user_id, 'enrolled_by_school', null, v_learner_params,
                             '/pass', v_dedupe, null, new.id, new.student_link_id);
    when 'student_moved' then
      perform private.notify(p.user_id, 'student_moved', new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'moved_branch', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'student_released' then
      perform private.notify(p.user_id, 'student_released', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'released_by_school', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'learner_left' then
      perform private.notify(p.user_id, 'learner_left', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
    when 'admin_invited' then
      -- Someone with an account sees the invite on the bell too.
      select u.id into v_learner from auth.users as u
       where u.email::text = new.detail ->> 'email' and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'team_invite', null,
                             v_learner_params || jsonb_build_object('role', 'admin'),
                             '/school?all', v_dedupe, null, new.id);
    when 'admin_joined', 'admin_declined', 'admin_left' then
      perform private.notify(p.user_id, new.action::text, new.school_id, v_params,
                             v_base || '/team', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'owner_changed' then
      perform private.notify(s.user_id, 'school_handed_over', new.school_id, v_params,
                             '/console/schools/' || new.school_id::text, v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_sent' then
      perform private.notify(s.user_id, 'bank_to_check', new.school_id, v_params,
                             '/console/payments', v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_reviewed' then
      perform private.notify(p.user_id,
                             case when (new.detail ->> 'approved')::boolean then 'bank_approved' else 'bank_refused' end,
                             new.school_id, v_params, v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'deal_set' then
      -- DriveRush set what it keeps of each pass (owner, 2026-12-03; a
      -- percentage since 2026-12-06): the owner hears, and reads it on the
      -- Agreement page.
      perform private.notify(p.user_id, 'deal_changed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               -- What DriveRush keeps in all: the deal and any live classes.
                               'percent', (new.detail ->> 'percent')::integer
                                          + coalesce((new.detail ->> 'live_percent')::integer, 0),
                               'starts', new.detail ->> 'starts_on', 'ends', new.detail ->> 'ends_on')),
                             v_base || '/agreement', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'live_set' then
      -- Live classes switched on or off (owner, 2026-12-18): staff's change
      -- goes to the owner, who accepts it on the Agreement page; the
      -- owner's own goes to DriveRush staff.
      if coalesce((new.detail ->> 'by_owner')::boolean, false) then
        perform private.notify(s.user_id, 'live_school_changed', new.school_id,
                               jsonb_strip_nulls(jsonb_build_object(
                                 'school', v_school, 'actor', v_actor,
                                 'on', (new.detail ->> 'on')::boolean,
                                 'live', (new.detail ->> 'live_percent')::integer)),
                               '/console/schools/' || new.school_id::text || '/payments',
                               v_dedupe, new.actor_id, new.id)
           from private.staff_people() as s;
      else
        perform private.notify(p.user_id, 'live_changed', new.school_id,
                               jsonb_strip_nulls(jsonb_build_object(
                                 'school', v_school, 'actor', v_actor,
                                 'on', (new.detail ->> 'on')::boolean,
                                 'live', (new.detail ->> 'live_percent')::integer,
                                 'percent', (new.detail ->> 'percent')::integer
                                            + coalesce((new.detail ->> 'live_percent')::integer, 0))),
                               v_base || '/live', v_dedupe, new.actor_id, new.id)
           from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
      end if;
    when 'bank_change_allowed' then
      -- DriveRush staff allowed an early bank change (owner, 2026-12-19):
      -- the owner hears, with the reason, and sends it from Passes.
      perform private.notify(p.user_id, 'bank_change_allowed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               'note', new.detail ->> 'note')),
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'price_changed' then
      perform private.notify(p.user_id, 'price_changed', new.school_id, v_params,
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    when 'branch_created', 'branch_updated' then
      perform private.notify(p.user_id, 'branch_changed', new.school_id, v_params,
                             v_base || '/branches', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    else
      null;
  end case;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_bank_rules (
  p_school_id uuid
)
  RETURNS TABLE (
    bank_live_since timestamp with time zone,
    keep_until      timestamp with time zone,
    sends_in_window integer,
    sends_left      integer,
    max_sends       integer,
    keep_days       integer,
    allowed_until   timestamp with time zone,
    blocked         text,
    next_send_at    timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from private.bank_rules_of(p_school_id);
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_live_status (
  p_school_id uuid
)
  RETURNS TABLE (
    live_on                     boolean,
    live_percent                integer,
    pending_acceptance          boolean,
    deal_percent                integer,
    default_live_percent        integer,
    live_percent_min            integer,
    live_percent_max            integer,
    total_percent_max           integer,
    price_kes                   integer,
    live_share_kes              integer,
    blocked                     text,
    owner_blocked               text,
    paused                      text,
    live_since                  date,
    first_month_until           date,
    week_start                  date,
    active_students             integer,
    class_hours                 numeric,
    class_hours_shown           numeric,
    left_learner_hours          numeric,
    next_week_class_hours_shown numeric,
    paid_until                  timestamp with time zone,
    locked_until                timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_s public.live_settings;
  v_money boolean;
  v_live integer;
  v_now record;
  v_next record;
  v_price integer;
  v_since date;
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_s := private.live_settings();
  v_money := private.is_school_owner(p_school_id) or private.is_staff();
  v_live := private.live_percent(p_school_id);
  v_since := private.live_since(p_school_id);
  select ps.price_kes into v_price from public.school_payment_settings as ps where ps.school_id = p_school_id;
  select * into v_now from private.live_allowance(p_school_id, null);
  select * into v_next from private.live_allowance(p_school_id, v_now.week_start + 7);
  return query select
    v_now.live_on,
    case when v_money then v_live end,
    v_live is not null and not private.school_deal_accepted(p_school_id),
    case when v_money then private.deal_percent(p_school_id) end,
    case when v_money then v_s.live_percent_default::integer end,
    case when v_money then v_s.live_percent_min::integer end,
    case when v_money then v_s.live_percent_max::integer end,
    case when v_money then least(v_s.total_percent_max, 60)::integer end,
    case when v_money then v_price end,
    case when v_money and v_price is not null
         then private.percent_of(v_price, coalesce(v_live, v_s.live_percent_default::integer)) end,
    private.live_blocked(p_school_id, coalesce(v_live, v_s.live_percent_default::integer), false),
    private.live_blocked(p_school_id, v_s.live_percent_default::integer, true),
    -- On, but not running now: why.
    case when v_live is null or v_now.live_on then null
         when not private.school_deal_accepted(p_school_id) then 'deal_not_accepted'
         when not private.school_takes_payments(p_school_id) then 'payments_not_ready'
         else 'school_inactive' end,
    v_since,
    case when v_since is not null and v_s.first_month_weeks > 0
         then v_since + v_s.first_month_weeks * 7 end,
    v_now.week_start,
    v_now.active_students,
    v_now.class_hours,
    v_now.class_hours_shown,
    v_now.left_learner_hours,
    v_next.class_hours_shown,
    v_now.paid_until,
    private.live_locked_until(p_school_id);
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_request_bank (
  p_school_id       uuid,
  p_actor           uuid,
  p_subaccount_code text,
  p_bank_label      text,
  p_account_name    text
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_slug text;
  v_replaced text;
  v_blocked text;
begin
  select s.slug into v_slug from public.schools as s
   where s.id = p_school_id and s.status in ('setup', 'active');
  if v_slug is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor
                    and m.role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select ps.pending_subaccount_code into v_replaced
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  -- One bank waits for DriveRush's check at a time (a new one replaces it).
  -- A live bank stays 30 days and at most 3 are sent in 30 days, unless
  -- staff allowed an early change (owner, 2026-12-19; bank_rules.sql). The
  -- payments function asked the same before Paystack made the subaccount.
  v_blocked := private.bank_send_blocked(p_school_id);
  if v_blocked is not null then
    raise exception '%', v_blocked using errcode = 'P0001';
  end if;
  insert into public.school_payment_settings (
    school_id, code, price_kes, pending_subaccount_code, pending_bank_label,
    pending_account_name, requested_by, requested_at, updated_by
  ) values (
    p_school_id, private.new_pass_code(v_slug), greatest(700, private.school_min_price(p_school_id)),
    btrim(p_subaccount_code), btrim(p_bank_label), nullif(btrim(p_account_name), ''),
    p_actor, now(), p_actor
  )
  on conflict (school_id) do update
    set pending_subaccount_code = excluded.pending_subaccount_code,
        pending_bank_label = excluded.pending_bank_label,
        pending_account_name = excluded.pending_account_name,
        requested_by = excluded.requested_by,
        requested_at = excluded.requested_at,
        review_note = null,
        updated_by = excluded.updated_by;
  perform private.audit(p_school_id, 'bank_sent', p_actor => p_actor);
  perform private.email_bank_change(p_school_id, 'requested', btrim(p_bank_label),
                                    p_account_name);
  return v_replaced;
end;
$function$;

CREATE OR REPLACE FUNCTION private.set_live_deal (
  p_school_id    uuid,
  p_live_percent integer,
  p_by_owner     boolean,
  p_note         text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_s public.live_settings := private.live_settings();
  v_today date := private.kenya_today();
  v_school public.schools;
  v_now public.school_deals;
  v_from integer;
  v_percent integer;
  v_ends date;
  v_id uuid;
  v_blocked text;
  v_later public.school_deals;
  v_cover public.school_deals;
  v_owner_email text;
begin
  -- One change at a time per school.
  select * into v_school from public.schools as s where s.id = p_school_id for update;
  if v_school.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_now := private.current_deal(p_school_id);
  v_from := v_now.live_percent;
  v_percent := private.deal_percent(p_school_id);

  if p_live_percent is null then
    if v_from is null then
      raise exception 'live_already_off' using errcode = 'P0001';
    end if;
    if v_school.status = 'archived' then
      raise exception 'school_inactive' using errcode = 'P0001';
    end if;
    -- Switching off leaves the deal's percentage alone and drops live, so
    -- DriveRush keeps less. When the deal in force waits for the owner
    -- (staff switched live on, say), the latest deal the owner accepted
    -- that kept at least as much covers it: switching off never leaves a
    -- school unable to take students.
    if v_now.acknowledged_at is null then
      select * into v_cover
        from public.school_deals as d
       where d.school_id = p_school_id
         and d.acknowledged_at is not null
         and d.driverush_percent + coalesce(d.live_percent, 0) >= v_percent
       order by d.acknowledged_at desc
       limit 1;
    end if;
    -- Once on, an owner's live classes stay on 7 days (owner, 2026-12-19).
    if p_by_owner and private.live_locked_until(p_school_id) is not null then
      raise exception 'live_locked' using errcode = 'P0001';
    end if;
    -- The owner may not pass a higher deal they have not accepted by
    -- switching off.
    if p_by_owner and not private.school_deal_accepted(p_school_id) and v_cover.id is null then
      raise exception 'deal_not_accepted' using errcode = 'P0001';
    end if;
  else
    if p_live_percent < v_s.live_percent_min or p_live_percent > v_s.live_percent_max then
      raise exception 'live_percent_out_of_range' using errcode = 'P0001';
    end if;
    if v_from is not distinct from p_live_percent then
      raise exception 'live_unchanged' using errcode = 'P0001';
    end if;
    v_blocked := private.live_blocked(p_school_id, p_live_percent, p_by_owner);
    if v_blocked is not null then
      raise exception '%', v_blocked using errcode = 'P0001';
    end if;
  end if;

  v_ends := case
    when v_now.id is not null and v_now.ends_on > v_today then v_now.ends_on
    else (v_today + make_interval(months => coalesce(
      (select (p.limits ->> 'deal_months')::integer from public.plans as p where p.code = 'school_pass'),
      6)))::date
  end;
  insert into public.school_deals (
    school_id, driverush_percent, live_percent, starts_on, ends_on, note, created_by,
    acknowledged_at, acknowledged_by
  ) values (
    p_school_id, v_percent, p_live_percent, v_today, v_ends,
    nullif(btrim(coalesce(p_note, '')), ''), auth.uid(),
    -- The owner's own change is accepted. Switching off only lowers
    -- DriveRush's share, so staff's keeps the deal in force's acceptance
    -- (or stands on the accepted deal that covers it, above); staff
    -- switching on waits for the owner like any deal.
    case when p_by_owner then now()
         when p_live_percent is null and v_now.acknowledged_at is not null then v_now.acknowledged_at
         when p_live_percent is null and v_cover.id is not null then now() end,
    case when p_by_owner then auth.uid()
         when p_live_percent is null and v_now.acknowledged_at is not null then v_now.acknowledged_by
         when p_live_percent is null and v_cover.id is not null then v_cover.acknowledged_by end
  )
  returning id into v_id;

  -- Each later deal (the one that will be in force on its day) carries the
  -- change too.
  for v_later in
    select distinct on (d.starts_on) d.*
      from public.school_deals as d
     where d.school_id = p_school_id and d.starts_on > v_today
     order by d.starts_on, d.created_at desc
  loop
    if v_later.live_percent is not distinct from p_live_percent then
      continue;
    end if;
    if p_live_percent is not null
       and v_later.driverush_percent + p_live_percent > least(v_s.total_percent_max, 60) then
      raise exception 'live_over_ceiling' using errcode = 'P0001';
    end if;
    insert into public.school_deals (
      school_id, driverush_percent, live_percent, starts_on, ends_on, note, created_by,
      acknowledged_at, acknowledged_by
    ) values (
      p_school_id, v_later.driverush_percent, p_live_percent, v_later.starts_on, v_later.ends_on,
      v_later.note, auth.uid(),
      case when v_later.acknowledged_at is null then null
           when p_by_owner then now()
           when p_live_percent is null then v_later.acknowledged_at end,
      case when v_later.acknowledged_at is null then null
           when p_by_owner then auth.uid()
           when p_live_percent is null then v_later.acknowledged_by end
    );
  end loop;

  perform private.audit(p_school_id, 'live_set', p_detail => jsonb_build_object(
    'deal_id', v_id, 'on', p_live_percent is not null, 'live_percent', p_live_percent,
    'from_live_percent', v_from, 'percent', v_percent, 'by_owner', p_by_owner,
    'starts_on', v_today, 'ends_on', v_ends));

  -- The owner gets the agreement with the change (a record of their own).
  select u.email::text into v_owner_email
    from public.school_members as m join auth.users as u on u.id = m.user_id
   where m.school_id = p_school_id and m.role = 'owner'
   order by m.created_at
   limit 1;
  if v_owner_email is not null then
    perform private.email_deal_notice(v_id, v_owner_email, false);
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_allow_bank_change (
  p_school_id uuid,
  p_note      text
)
  RETURNS timestamp WITH time zone
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_allow_bank_change(p_school_id, p_note);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_allow_bank_change"(uuid, text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_subaccounts_to_verify()
  RETURNS TABLE (
    school_id   uuid,
    school_name text,
    code        text,
    role        text,
    bank_label  text,
    made_at     timestamp with time zone,
    checked_at  timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.admin_subaccounts_to_verify();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_subaccounts_to_verify"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.school_bank_rules (
  p_school_id uuid
)
  RETURNS TABLE (
    bank_live_since timestamp with time zone,
    keep_until      timestamp with time zone,
    sends_in_window integer,
    sends_left      integer,
    max_sends       integer,
    keep_days       integer,
    allowed_until   timestamp with time zone,
    blocked         text,
    next_send_at    timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.school_bank_rules(p_school_id);
$function$;

REVOKE ALL ON FUNCTION "public"."school_bank_rules"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.school_bank_send_blocked (
  p_school_id uuid
)
  RETURNS text
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select private.bank_send_blocked(p_school_id);
$function$;

REVOKE ALL ON FUNCTION "public"."school_bank_send_blocked"(uuid) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.school_live_status (
  p_school_id uuid
)
  RETURNS TABLE (
    live_on                     boolean,
    live_percent                integer,
    pending_acceptance          boolean,
    deal_percent                integer,
    default_live_percent        integer,
    live_percent_min            integer,
    live_percent_max            integer,
    total_percent_max           integer,
    price_kes                   integer,
    live_share_kes              integer,
    blocked                     text,
    owner_blocked               text,
    paused                      text,
    live_since                  date,
    first_month_until           date,
    week_start                  date,
    active_students             integer,
    class_hours                 numeric,
    class_hours_shown           numeric,
    left_learner_hours          numeric,
    next_week_class_hours_shown numeric,
    paid_until                  timestamp with time zone,
    locked_until                timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.school_live_status(p_school_id);
$function$;

REVOKE ALL ON FUNCTION "public"."school_live_status"(uuid) FROM PUBLIC, "anon";

ALTER TABLE "public"."school_payment_settings"
  ADD CONSTRAINT "school_payment_settings_bank_change_allowed_by_fkey" FOREIGN KEY (bank_change_allowed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX school_payment_settings_allowed_by_idx ON public.school_payment_settings USING btree (bank_change_allowed_by);

CREATE TRIGGER school_payment_settings_bank_live_since
  BEFORE INSERT OR UPDATE OF paystack_subaccount_code ON public.school_payment_settings
  FOR EACH ROW
  EXECUTE FUNCTION private.on_bank_live();

COMMENT ON FUNCTION "private"."admin_allow_bank_change"(uuid, text) IS 'Staff allow a school an early bank change for 7 days, with a reason; audited.';

COMMENT ON FUNCTION "private"."admin_subaccounts_to_verify"() IS 'Staff: every live or waiting subaccount Paystack still needs verified on its dashboard (made-up codes left out).';

COMMENT ON FUNCTION "private"."bank_rules"() IS 'How often a bank may change (owner, 2026-12-19): a live bank stays 30 days, 3 sends in 30 days, an early change allowed for 7.';

COMMENT ON FUNCTION "private"."bank_rules_of"(uuid) IS 'A school''s bank against the rules: live since, kept until, sends left, an allowed change, why a send is refused and from when.';

COMMENT ON FUNCTION "private"."bank_send_blocked"(uuid) IS 'Why the owner may not send a bank now (bank_too_soon, bank_limit), or null.';

COMMENT ON FUNCTION "private"."live_lock_days"() IS 'Days an owner''s live classes stay on once they start (owner, 2026-12-19): 7.';

COMMENT ON FUNCTION "private"."live_locked_until"(uuid) IS 'Until when the owner may not switch live classes off (7 days from their switch-on or their yes); null when free.';

COMMENT ON FUNCTION "private"."on_bank_live"() IS 'Trigger: a new live bank starts its 30 days and ends an early change staff allowed.';

COMMENT ON FUNCTION "private"."school_bank_rules"(uuid) IS 'A school''s bank rules for its members and staff.';

COMMENT ON FUNCTION "private"."school_live_status"(uuid) IS 'A school''s live classes: on or why not, the live percentage (owner and staff), this week''s and next week''s hours.';

COMMENT ON FUNCTION "public"."admin_allow_bank_change"(uuid, text) IS 'Staff allow a school an early bank change for 7 days, with a reason.';

COMMENT ON FUNCTION "public"."admin_subaccounts_to_verify"() IS 'Staff: every live or waiting subaccount Paystack still needs verified on its dashboard.';

COMMENT ON FUNCTION "public"."school_bank_rules"(uuid) IS 'A school''s bank rules for its members and staff.';

COMMENT ON FUNCTION "public"."school_bank_send_blocked"(uuid) IS 'The payments function asks this before Paystack makes a subaccount (service role).';

COMMENT ON FUNCTION "public"."school_live_status"(uuid) IS 'A school''s live classes: on or why not, the live percentage (owner and staff), this week''s and next week''s hours.';

REVOKE ALL ON FUNCTION "private"."admin_allow_bank_change"(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_allow_bank_change"(uuid, text) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_allow_bank_change"(uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_allow_bank_change"(uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_allow_bank_change"(uuid, text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_subaccounts_to_verify"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_subaccounts_to_verify"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_subaccounts_to_verify"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_subaccounts_to_verify"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_subaccounts_to_verify"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."bank_rules"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."bank_rules"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."bank_rules"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."bank_rules"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."bank_rules_of"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."bank_rules_of"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."bank_rules_of"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."bank_rules_of"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."bank_send_blocked"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."bank_send_blocked"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."bank_send_blocked"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."bank_send_blocked"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_lock_days"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_lock_days"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_lock_days"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_lock_days"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_locked_until"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_locked_until"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_locked_until"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_locked_until"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."on_bank_live"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."on_bank_live"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."on_bank_live"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."on_bank_live"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_bank_rules"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."school_bank_rules"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."school_bank_rules"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_bank_rules"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_bank_rules"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_live_status"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."school_live_status"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."school_live_status"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_live_status"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_live_status"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_allow_bank_change"(uuid, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_allow_bank_change"(uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_allow_bank_change"(uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_allow_bank_change"(uuid, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_subaccounts_to_verify"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_subaccounts_to_verify"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_subaccounts_to_verify"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_subaccounts_to_verify"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."school_bank_rules"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."school_bank_rules"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_bank_rules"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_bank_rules"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "public"."school_bank_send_blocked"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_bank_send_blocked"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_bank_send_blocked"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."school_live_status"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."school_live_status"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_live_status"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_live_status"(uuid) TO "service_role";

-- A bank live before these rules counts from its last review (or its last
-- change), so its 30 days are already over or nearly so (owner, 2026-12-19).
UPDATE "public"."school_payment_settings"
   SET "bank_live_since" = coalesce("reviewed_at", "updated_at")
 WHERE "paystack_subaccount_code" IS NOT NULL AND "bank_live_since" IS NULL;
