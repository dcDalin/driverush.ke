-- Every email DriveRush sends itself is queued by the database (owner,
-- 2026-12-09; supabase/schemas/notifications/functions/outbound_emails.sql):
-- the function that makes a change (an invite, a hand-over, a deal, a bank
-- decision, a welcome) writes the email to public.outbound_emails and the
-- pgmq queue `outbound_emails` in its own transaction, and wakes the Edge
-- Function `notification-emails` through pg_net once it commits. Made by
-- `supabase db schema declarative sync` from supabase/schemas; the last
-- statement makes the queue (private.setup_jobs, idempotent).

SET local check_function_bodies = off;

CREATE TABLE "public"."outbound_emails" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "kind"       text                     NOT NULL,
  "to_email"   extensions.citext        NOT NULL,
  "params"     jsonb                    NOT NULL DEFAULT '{}'::jsonb,
  "dedupe_key" text,
  "school_id"  uuid,
  "state"      text                     NOT NULL DEFAULT 'queued'::text,
  "created_at" timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  "sent_at"    timestamp with time zone,
  CONSTRAINT "outbound_emails_dedupe_key_key" UNIQUE (dedupe_key),
  CONSTRAINT "outbound_emails_kind_check"
    CHECK
    ((kind = ANY (ARRAY['student_invite'::text, 'student_released'::text, 'invite_withdrawn'::text, 'admin_invite'::text, 'admin_removed'::text, 'owner_invite'::text,
    'bank_decision'::text, 'deal_notice'::text, 'welcome_learner'::text, 'welcome_owner'::text, 'welcome_admin'::text]))),
  CONSTRAINT "outbound_emails_params_check" CHECK ((jsonb_typeof(params) = 'object'::text)),
  CONSTRAINT "outbound_emails_pkey" PRIMARY KEY (id),
  CONSTRAINT "outbound_emails_state_check" CHECK ((state = ANY (ARRAY['queued'::text, 'sent'::text, 'failed'::text])))
);

ALTER TABLE "public"."outbound_emails"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."outbound_emails" FROM "anon", "authenticated";

CREATE OR REPLACE FUNCTION private.ack_outbound_email (
  p_msg_id   bigint,
  p_email_id uuid,
  p_state    text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_email public.outbound_emails;
begin
  if p_state = 'sent' then
    update public.outbound_emails set state = 'sent', sent_at = now()
     where id = p_email_id and state = 'queued'
    returning * into v_email;
    if v_email.kind = 'deal_notice' then
      update public.school_deals set notified_at = now()
       where id = (v_email.params ->> 'dealId')::uuid and notified_at is null;
    end if;
    perform pgmq.delete('outbound_emails', p_msg_id);
  elsif p_state <> 'retry' then
    raise exception 'bad_state' using errcode = '22023';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_create_school (
  p_name        text,
  p_slug        text,
  p_owner_email text,
  p_percent     integer DEFAULT NULL::integer,
  p_months      integer DEFAULT NULL::integer
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_school_id uuid;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.schools (name, slug, created_by, status)
  values (
    btrim(p_name),
    lower(btrim(p_slug)),
    auth.uid(),
    case when nullif(btrim(coalesce(p_owner_email, '')), '') is null
         then 'setup'::public.school_status else 'active'::public.school_status end
  )
  returning id into v_school_id;

  perform private.set_school_deal(
    v_school_id,
    coalesce(p_percent, (select (p.limits ->> 'default_percent')::integer
                           from public.plans as p where p.code = 'school_pass'), 25),
    null, p_months, null);

  if nullif(btrim(coalesce(p_owner_email, '')), '') is not null then
    perform private.set_school_owner(v_school_id, lower(btrim(p_owner_email))::extensions.citext, auth.uid());
    -- The owner's invite, then their deal with the agreement attached.
    perform private.email_member_invite(i.id)
       from public.school_member_invites as i
      where i.school_id = v_school_id and i.status = 'pending' and i.role = 'owner';
    perform private.email_deal_notice(d.id, p_owner_email, true)
       from public.school_deals as d where d.school_id = v_school_id
      order by d.created_at desc limit 1;
  end if;
  return v_school_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_hand_over_school (
  p_school_id           uuid,
  p_owner_email         text,
  p_keep_previous_owner boolean DEFAULT false
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_status public.school_status;
  v_result text;
  v_setup jsonb;
  v_admins integer := 0;
  v_email extensions.citext := lower(btrim(p_owner_email))::extensions.citext;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into v_status from public.schools where id = p_school_id for update;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status = 'archived' then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  v_result := private.set_school_owner(p_school_id, v_email, auth.uid(), p_keep_previous_owner);
  if v_status = 'setup' then
    update public.schools set status = 'active' where id = p_school_id;
    -- The admins staff added during set-up are emailed now: their invites
    -- run 7 days from today, however long set-up took (a lapsed one would
    -- be emailed but could not be taken up).
    update public.school_member_invites
       set expires_at = now() + private.invite_lifetime(), last_sent_at = now()
     where school_id = p_school_id and status = 'pending' and role = 'admin';
    with held as (
      select private.email_member_invite(i.id) as id
        from public.school_member_invites as i
       where i.school_id = p_school_id and i.status = 'pending' and i.role = 'admin'
      union all
      select private.queue_email('admin_invite', u.email::text,
               jsonb_build_object('school', s.name, 'branches', coalesce((
                 select jsonb_agg(b.name order by b.name)
                   from public.school_member_branches as mb
                   join public.school_branches as b on b.id = mb.branch_id
                  where mb.member_id = m.id), '[]'::jsonb)),
               p_school_id)
        from public.school_members as m
        join auth.users as u on u.id = m.user_id
        join public.schools as s on s.id = m.school_id
       where m.school_id = p_school_id and m.role = 'admin'
    )
    select count(*) filter (where id is not null) into v_admins from held;
    -- The owner hears what DriveRush set up and what is left for them.
    v_setup := jsonb_build_object(
      'logo', exists (select 1 from public.school_profiles as p
                       where p.school_id = p_school_id and p.logo is not null),
      'profile', exists (select 1 from public.school_profiles as p
                          where p.school_id = p_school_id and (p.tagline is not null or p.about is not null)),
      'branches', (select count(*) from public.school_branches as b
                    where b.school_id = p_school_id and b.is_active),
      'admins', v_admins,
      'livery', case
        when exists (select 1 from public.school_liveries as l where l.school_id = p_school_id and l.status = 'live') then 'live'
        when exists (select 1 from public.school_liveries as l where l.school_id = p_school_id and l.status = 'draft') then 'draft'
        else 'none' end);
  end if;
  -- The owner's invite, then the school's deal with DriveRush (as agreed
  -- when it was set up, or changed since) with the agreement attached.
  perform private.email_member_invite(i.id, v_setup)
     from public.school_member_invites as i
    where i.school_id = p_school_id and i.status = 'pending' and i.role = 'owner' and i.email = v_email;
  perform private.email_deal_notice(d.id, v_email::text, true)
     from public.school_deals as d where d.school_id = p_school_id
    order by d.created_at desc limit 1;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_review_bank (
  p_school_id uuid,
  p_approve   boolean,
  p_note      text
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_settings public.school_payment_settings;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_settings from public.school_payment_settings as ps
   where ps.school_id = p_school_id for update;
  if v_settings.pending_subaccount_code is null then
    raise exception 'nothing_to_review' using errcode = 'P0001';
  end if;
  if coalesce(p_approve, false) then
    update public.school_payment_settings
       set paystack_subaccount_code = v_settings.pending_subaccount_code,
           bank_label = v_settings.pending_bank_label,
           account_name = v_settings.pending_account_name,
           pending_subaccount_code = null, pending_bank_label = null,
           pending_account_name = null, requested_at = null,
           reviewed_by = auth.uid(), reviewed_at = now(), review_note = null,
           updated_by = auth.uid()
     where school_id = p_school_id;
    perform private.audit(p_school_id, 'bank_reviewed',
                          p_detail => jsonb_build_object('approved', true));
    perform private.queue_email('bank_decision', (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
      jsonb_build_object('school', (select s.name from public.schools as s where s.id = p_school_id),
                         'approved', true, 'bank', v_settings.pending_bank_label, 'note', null),
      p_school_id);
    return v_settings.paystack_subaccount_code;
  end if;
  update public.school_payment_settings
     set pending_subaccount_code = null, pending_bank_label = null,
         pending_account_name = null, requested_at = null,
         reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = coalesce(nullif(btrim(p_note), ''), 'Not approved. Call DriveRush.'),
         updated_by = auth.uid()
   where school_id = p_school_id;
  perform private.audit(p_school_id, 'bank_reviewed',
                        p_detail => jsonb_build_object('approved', false));
  perform private.queue_email('bank_decision', (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = p_school_id),
                       'approved', false, 'bank', v_settings.pending_bank_label,
                       'note', nullif(btrim(coalesce(p_note, '')), '')),
    p_school_id);
  return v_settings.pending_subaccount_code;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_set_school_deal (
  p_school_id uuid,
  p_percent   integer,
  p_starts_on date    DEFAULT NULL::date,
  p_months    integer DEFAULT NULL::integer,
  p_note      text    DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_status public.school_status;
  v_deal_id uuid;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select s.status into v_status from public.schools as s where s.id = p_school_id;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status = 'archived' then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  v_deal_id := private.set_school_deal(p_school_id, p_percent, p_starts_on, p_months, p_note);
  -- The owner gets the new deal with its agreement; a school still being
  -- set up gets its newest deal at the hand-over instead.
  if v_status <> 'setup' then
    perform private.email_deal_notice(v_deal_id, coalesce(
      (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
      (select i.email::text from public.school_member_invites as i
        where i.school_id = p_school_id and i.role = 'owner' and i.status = 'pending' and i.expires_at > now()
        order by i.last_sent_at desc limit 1)), false);
  end if;
  return v_deal_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.claim_outbound_emails (
  p_batch integer DEFAULT 50
)
  RETURNS TABLE (
    msg_id   bigint,
    email_id uuid,
    kind     text,
    to_email text,
    params   jsonb
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_msg record;
  v_id uuid;
begin
  for v_msg in
    select * from pgmq.read('outbound_emails', 120, least(greatest(coalesce(p_batch, 50), 1), 100))
  loop
    v_id := (v_msg.message ->> 'email_id')::uuid;
    if v_msg.read_ct > 5 then
      perform pgmq.archive('outbound_emails', v_msg.msg_id);
      update public.outbound_emails set state = 'failed' where id = v_id;
      continue;
    end if;
    return query
      select v_msg.msg_id, e.id, e.kind, e.to_email::text, e.params
        from public.outbound_emails as e
       where e.id = v_id and e.state = 'queued';
    if not found then
      perform pgmq.delete('outbound_emails', v_msg.msg_id);
    end if;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION private.complete_onboarding (
  p_full_name  text,
  p_username   text,
  p_is_private boolean
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles as p
              where p.id = auth.uid() and p.onboarded_at is not null) then
    raise exception 'already_onboarded' using errcode = 'P0001';
  end if;
  if p_full_name is null or p_username is null or p_is_private is null then
    raise exception 'missing_field' using errcode = 'P0001';
  end if;
  perform private.write_my_profile(p_full_name, p_username, p_is_private, true);
  -- The welcome, once (owner, 2026-12-08). Someone a school's team is
  -- waiting for gets the team's welcome when they accept instead.
  if not exists (select 1 from public.school_member_invites as i
                  where i.email = private.my_confirmed_email() and i.status = 'pending'
                    and i.expires_at > now()) then
    perform private.queue_email('welcome_learner',
      (select u.email::text from auth.users as u where u.id = auth.uid()),
      (select jsonb_build_object('userId', p.id, 'fullName', nullif(btrim(p.full_name), ''),
                                 'username', p.username::text, 'inviteCode', p.invite_code)
         from public.profiles as p where p.id = auth.uid()),
      null, 'welcome-learner/' || auth.uid());
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.email_deal_notice (
  p_deal_id uuid,
  p_to      text,
  p_first   boolean
)
  RETURNS uuid
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.queue_email(
    'deal_notice', p_to,
    jsonb_build_object(
      'dealId', d.id, 'schoolId', s.id, 'school', s.name, 'slug', s.slug,
      'percent', d.driverush_percent, 'startsOn', d.starts_on, 'endsOn', d.ends_on,
      'note', d.note, 'createdAt', d.created_at, 'first', p_first,
      'minPriceKes', private.school_min_price(s.id),
      'priceKes', (select ps.price_kes from public.school_payment_settings as ps where ps.school_id = s.id)),
    s.id)
    from public.school_deals as d
    join public.schools as s on s.id = d.school_id
   where d.id = p_deal_id;
$function$;

CREATE OR REPLACE FUNCTION private.email_member_invite (
  p_invite_id uuid,
  p_setup     jsonb DEFAULT NULL::jsonb
)
  RETURNS uuid
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.queue_email(
    case when i.role = 'owner' then 'owner_invite' else 'admin_invite' end,
    i.email::text,
    case when i.role = 'owner'
         then jsonb_build_object('school', s.name, 'setup', p_setup)
         else jsonb_build_object('school', s.name, 'branches', coalesce((
                select jsonb_agg(b.name order by b.name)
                  from public.school_branches as b
                 where b.id = any (i.branch_ids)), '[]'::jsonb))
    end,
    i.school_id)
    from public.school_member_invites as i
    join public.schools as s on s.id = i.school_id
   where i.id = p_invite_id and i.status = 'pending';
$function$;

CREATE OR REPLACE FUNCTION private.email_student_invite (
  p_link_id uuid
)
  RETURNS uuid
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.queue_email(
    'student_invite', l.email::text,
    jsonb_build_object('school', s.name, 'branch', b.name, 'linkId', l.id),
    l.school_id)
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id
    left join public.school_branches as b on b.id = l.branch_id
   where l.id = p_link_id and l.status = 'pending'
     and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id);
$function$;

CREATE OR REPLACE FUNCTION private.kick_notification_emails()
  RETURNS bigint
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if coalesce((select sum(m.queue_length) from pgmq.metrics_all() as m
                where m.queue_name in ('notification_emails', 'outbound_emails')), 0) = 0 then
    return null;
  end if;
  return private.post_email_function();
end;
$function$;

CREATE OR REPLACE FUNCTION private.post_email_function()
  RETURNS bigint
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notification_emails_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/notification-emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$function$;

CREATE OR REPLACE FUNCTION private.queue_email (
  p_kind      text,
  p_to        text,
  p_params    jsonb,
  p_school_id uuid  DEFAULT NULL::uuid,
  p_key       text  DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_id uuid;
begin
  if nullif(btrim(coalesce(p_to, '')), '') is null then
    return null;
  end if;
  insert into public.outbound_emails (kind, to_email, params, school_id, dedupe_key)
  values (p_kind, lower(btrim(p_to))::extensions.citext, coalesce(p_params, '{}'::jsonb), p_school_id, p_key)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  if v_id is null then
    return null;
  end if;
  perform pgmq.send('outbound_emails', jsonb_build_object('email_id', v_id));
  if coalesce(current_setting('driverush.emails_woken', true), '') = '' then
    perform set_config('driverush.emails_woken', 'yes', true);
    perform private.post_email_function();
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_accept_member_invite (
  p_invite_id uuid
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_uid uuid := auth.uid();
  v_invite public.school_member_invites;
  v_member_id uuid;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id for update;
  if v_uid is null or v_invite.id is null
     or v_invite.email is distinct from private.my_confirmed_email() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.schools where id = v_invite.school_id
                and status in ('setup', 'archived')) then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;

  perform private.accept_member_invites(v_uid, p_invite_id);
  select id into v_member_id from public.school_members
   where school_id = v_invite.school_id and user_id = v_uid;
  perform private.audit(v_invite.school_id,
                        case when v_invite.role = 'owner' then 'owner_changed'
                             else 'admin_joined' end::public.school_audit_action,
                        v_invite.branch_ids[1], p_member_id => v_member_id,
                        p_subject_user_id => v_uid,
                        p_detail => jsonb_build_object('invite_id', p_invite_id));
  -- The team's welcome, once (owner, 2026-12-08).
  perform private.queue_email(
    case when v_invite.role = 'owner' then 'welcome_owner' else 'welcome_admin' end,
    v_invite.email::text,
    jsonb_build_object(
      'inviteId', p_invite_id, 'schoolId', v_invite.school_id,
      'school', (select s.name from public.schools as s where s.id = v_invite.school_id),
      'fullName', (select nullif(btrim(p.full_name), '') from public.profiles as p where p.id = v_uid)),
    v_invite.school_id, 'welcome-team/' || p_invite_id);
  return v_invite.school_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_add_admin (
  p_school_id  uuid,
  p_email      text,
  p_branch_ids uuid[]
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_member public.school_members;
  v_invite public.school_member_invites;
  v_invite_id uuid;
begin
  if not private.can_manage_school(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.assert_school_branches(p_school_id, p_branch_ids);

  -- Already on the team (the owner sees them there): their branches change.
  select m.* into v_member
    from public.school_members as m
    join auth.users as u on u.id = m.user_id
   where m.school_id = p_school_id and u.email::extensions.citext = v_email;
  if v_member.role = 'owner' then
    raise exception 'already_owner' using errcode = 'P0001';
  end if;
  if v_member.id is not null then
    delete from public.school_member_branches where member_id = v_member.id;
    insert into public.school_member_branches (member_id, branch_id, school_id)
    select v_member.id, x.id, p_school_id from unnest(p_branch_ids) as x(id)
    on conflict do nothing;
    perform private.audit(p_school_id, 'admin_branches_changed', p_branch_ids[1],
                          p_member_id => v_member.id, p_subject_user_id => v_member.user_id);
    return 'updated';
  end if;

  select * into v_invite from public.school_member_invites
   where school_id = p_school_id and email = v_email and status = 'pending'
   for update;
  if v_invite.role = 'owner' then
    raise exception 'already_owner' using errcode = 'P0001';
  end if;
  if v_invite.id is not null then
    -- Asked again: new branches, sent again within the limits, renewed.
    perform private.invite_resend(v_invite.last_sent_at, v_invite.sent_count);
    if v_invite.expires_at <= now() then
      perform private.assert_admin_room(p_school_id);
    end if;
    update public.school_member_invites
       set branch_ids = p_branch_ids,
           expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_invite.id;
    -- Emailed, unless the school is being set up: then at its hand-over.
    if (select s.status from public.schools as s where s.id = p_school_id) <> 'setup' then
      perform private.email_member_invite(v_invite.id);
    end if;
    return 'invited';
  end if;

  -- The 50-admin limit is checked by the invites' trigger.
  insert into public.school_member_invites (school_id, email, role, branch_ids, invited_by)
  values (p_school_id, v_email, 'admin', p_branch_ids, auth.uid())
  returning id into v_invite_id;
  perform private.audit(p_school_id, 'admin_invited', p_branch_ids[1],
                        p_detail => jsonb_build_object('invite_id', v_invite_id, 'email', v_email::text));
  -- Emailed, unless the school is being set up: then at its hand-over.
  if (select s.status from public.schools as s where s.id = p_school_id) <> 'setup' then
    perform private.email_member_invite(v_invite_id);
  end if;
  return 'invited';
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_add_student (
  p_branch_id uuid,
  p_email     text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_branch public.school_branches;
  v_link_id uuid;
  v_open public.school_student_links;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_branch from public.school_branches where id = p_branch_id;
  if v_branch.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not v_branch.is_active then
    raise exception 'branch_inactive' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_branch.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;

  -- Already open with this school: an enrolment is refused (nothing to
  -- send); a waiting invite is sent again, within the limits, and renewed.
  select * into v_open from public.school_student_links
   where school_id = v_branch.school_id and email = v_email and status in ('pending', 'active')
   for update;
  if v_open.status = 'active' then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  if v_open.id is not null then
    perform private.invite_resend(v_open.last_sent_at, v_open.sent_count);
    update public.school_student_links
       set expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_open.id;
    perform private.audit(v_branch.school_id, 'invite_resent', v_open.branch_id, v_open.id);
    perform private.email_student_invite(v_open.id);
    return v_open.id;
  end if;

  -- A school invites at most so many new students a day (each one is an
  -- email to any address): the pen test, 2026-11-28.
  if (select count(*) from public.school_student_links as l
       where l.school_id = v_branch.school_id
         and l.added_at >= private.nairobi_day_start(now()))
     >= private.student_invite_daily_cap() then
    raise exception 'invite_limit' using errcode = 'P0001';
  end if;

  -- Always an invite, never an enrolment that starts by itself (owner,
  -- 2026-11-28/30): the learner says yes by paying before the school sees
  -- their progress, and the school is never told whether an email has an
  -- account (no user_id until the learner pays).
  -- Added in a class at once (school_add_students sets the batch) or alone.
  insert into public.school_student_links (school_id, branch_id, email, added_by, source)
  values (v_branch.school_id, p_branch_id, v_email, auth.uid(),
          case when coalesce(current_setting('driverush.audit_bulk', true), '') <> ''
               then 'bulk'::public.enrolment_source else 'invite' end)
  returning id into v_link_id;
  perform private.audit(v_branch.school_id, 'student_invited', p_branch_id, v_link_id);
  perform private.email_student_invite(v_link_id);

  return v_link_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_cancel_member_invite (
  p_invite_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_invite public.school_member_invites;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id;
  if v_invite.id is null or not private.can_manage_school(v_invite.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Only staff withdraw an owner invite (owners are theirs to set).
  if v_invite.role = 'owner' and not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_member_invites
     set status = 'cancelled', closed_at = now()
   where id = p_invite_id and status = 'pending';
  if found then
    perform private.audit(v_invite.school_id, 'admin_invite_withdrawn',
                          p_detail => jsonb_build_object('invite_id', p_invite_id, 'email', v_invite.email::text));
    -- Its person is told, unless it was never sent (held during set-up).
    if (select s.status from public.schools as s where s.id = v_invite.school_id) <> 'setup' then
      perform private.queue_email('invite_withdrawn', v_invite.email::text,
        jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_invite.school_id)),
        v_invite.school_id);
    end if;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_cancel_student_invite (
  p_link_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_student_links
     set status = 'cancelled', ended_at = now()
   where id = p_link_id and status = 'pending';
  if not found then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.audit(v_link.school_id, 'invite_withdrawn', v_link.branch_id, p_link_id);
  perform private.queue_email('invite_withdrawn', v_link.email::text,
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_link.school_id)),
    v_link.school_id);
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_release_student (
  p_link_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.end_link(p_link_id, 'released');
  perform private.audit(v_link.school_id, 'student_released', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id);
  perform private.queue_email('student_released', v_link.email::text,
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_link.school_id)),
    v_link.school_id);
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_remove_admin (
  p_member_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_member public.school_members;
begin
  select * into v_member from public.school_members where id = p_member_id;
  if v_member.id is null or not private.can_manage_school(v_member.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_member.role <> 'admin' then
    raise exception 'not_admin' using errcode = 'P0001';
  end if;
  -- The person, not the membership, is the subject: it is gone after this.
  perform private.audit(v_member.school_id, 'admin_removed', p_subject_user_id => v_member.user_id);
  -- Told by email, unless the school is being set up (nobody is, then).
  if (select s.status from public.schools as s where s.id = v_member.school_id) <> 'setup' then
    perform private.queue_email('admin_removed',
      (select u.email::text from auth.users as u where u.id = v_member.user_id),
      jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_member.school_id)),
      v_member.school_id);
  end if;
  delete from public.school_members where id = p_member_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_resend_member_invite (
  p_invite_id uuid
)
  RETURNS TABLE (
    email       text,
    role        public.school_role,
    branch_ids  uuid[],
    school_name text
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_invite public.school_member_invites;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id for update;
  if v_invite.id is null
     or not private.can_manage_school(v_invite.school_id)
     or (v_invite.role = 'owner' and not private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_invite.last_sent_at, v_invite.sent_count);
  -- A lapsed admin invite is not counted in the 50; renewing it must fit.
  if v_invite.role = 'admin' and v_invite.expires_at <= now() then
    perform private.assert_admin_room(v_invite.school_id);
  end if;
  update public.school_member_invites
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_invite_id;
  if (select s.status from public.schools as s where s.id = v_invite.school_id) <> 'setup' then
    perform private.email_member_invite(p_invite_id);
  end if;
  return query
    select v_invite.email::text, v_invite.role, v_invite.branch_ids, s.name
      from public.schools as s
     where s.id = v_invite.school_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_resend_student_invite (
  p_link_id uuid
)
  RETURNS TABLE (
    email       text,
    branch_name text,
    school_name text
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_link.last_sent_at, v_link.sent_count);
  update public.school_student_links
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'invite_resent', v_link.branch_id, p_link_id);
  perform private.email_student_invite(p_link_id);
  return query
    select v_link.email::text, b.name, s.name
      from public.school_branches as b
      join public.schools as s on s.id = b.school_id
     where b.id = v_link.branch_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.setup_jobs()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'notification_emails') then
    perform pgmq.create('notification_emails');
  end if;
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'outbound_emails') then
    perform pgmq.create('outbound_emails');
  end if;
  perform cron.schedule('notification-emails', '* * * * *', 'select private.kick_notification_emails()');
  perform cron.schedule('notify-daily', '0 3 * * *', 'select private.notify_daily()');
  perform cron.schedule('notify-follow-ups', '0 15 * * *', 'select private.notify_follow_ups()');
  perform cron.schedule('notify-weekly', '0 5 * * 1', 'select private.notify_weekly()');
  perform cron.schedule('prune-notifications', '30 0 * * *', 'select private.prune_notifications()');
  perform cron.schedule('payment-reconcile', '*/15 * * * *', 'select private.kick_payment_jobs(''reconcile'')');
  perform cron.schedule('payment-daily', '40 2 * * *', 'select private.kick_payment_jobs(''daily'')');
  perform cron.schedule('ledger-recognise', '50 2 * * *', 'select private.ledger_recognise(private.nairobi_date(now()))');
  perform cron.schedule('progress-nightly', '10 3 * * *', 'select private.progress_nightly()');
  perform cron.schedule('prune-job-history', '20 3 * * *', 'select private.prune_job_history()');
end;
$function$;

CREATE OR REPLACE FUNCTION public.ack_outbound_email (
  p_msg_id   bigint,
  p_email_id uuid,
  p_state    text
)
  RETURNS void
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.ack_outbound_email(p_msg_id, p_email_id, p_state);
$function$;

REVOKE ALL ON FUNCTION "public"."ack_outbound_email"(bigint, uuid, text) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.claim_outbound_emails (
  p_batch integer DEFAULT 50
)
  RETURNS TABLE (
    msg_id   bigint,
    email_id uuid,
    kind     text,
    to_email text,
    params   jsonb
  )
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select * from private.claim_outbound_emails(p_batch);
$function$;

REVOKE ALL ON FUNCTION "public"."claim_outbound_emails"(integer) FROM PUBLIC, "anon", "authenticated";

ALTER TABLE "public"."outbound_emails"
  ADD CONSTRAINT "outbound_emails_school_id_fkey" FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE SET NULL;

CREATE INDEX outbound_emails_created_at_idx ON public.outbound_emails USING btree (created_at);

CREATE INDEX outbound_emails_school_id_idx ON public.outbound_emails USING btree (school_id);

CREATE INDEX outbound_emails_to_email_idx ON public.outbound_emails USING btree (to_email);

COMMENT ON FUNCTION "private"."ack_outbound_email"(bigint, uuid, text) IS 'Marks an outbound email sent (a deal notice: notified) or leaves it to retry.';

COMMENT ON FUNCTION "private"."claim_outbound_emails"(integer) IS 'A batch of waiting outbound emails for the Edge Function; gives up on one read five times.';

COMMENT ON FUNCTION "private"."email_deal_notice"(uuid, text, boolean) IS 'Queues a school''s deal notice (with its agreement PDF) to its owner.';

COMMENT ON FUNCTION "private"."email_member_invite"(uuid, jsonb) IS 'Queues an owner''s or admin''s team invite email.';

COMMENT ON FUNCTION "private"."email_student_invite"(uuid) IS 'Queues a student''s invite email, unless it no longer waits or the learner said no.';

COMMENT ON FUNCTION "private"."post_email_function"() IS 'Wakes the email Edge Function (Vault''s URL and secret); nothing when not set up.';

COMMENT ON FUNCTION "private"."queue_email"(text, text, jsonb, uuid, text) IS 'Queues one of DriveRush''s own emails in the caller''s transaction and wakes the sender once it commits.';

COMMENT ON FUNCTION "public"."ack_outbound_email"(bigint, uuid, text) IS 'The Edge Function''s way in to ack_outbound_email (service role).';

COMMENT ON FUNCTION "public"."claim_outbound_emails"(integer) IS 'The Edge Function''s way in to claim_outbound_emails (service role).';

COMMENT ON TABLE "public"."outbound_emails" IS 'Every email DriveRush sends itself, queued by the change that causes it and sent by the notification-emails Edge Function (owner, 2026-12-09).';

REVOKE ALL ON FUNCTION "private"."ack_outbound_email"(bigint, uuid, text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."ack_outbound_email"(bigint, uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."ack_outbound_email"(bigint, uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."ack_outbound_email"(bigint, uuid, text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."claim_outbound_emails"(integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."claim_outbound_emails"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."claim_outbound_emails"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."claim_outbound_emails"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "private"."email_deal_notice"(uuid, text, boolean) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."email_deal_notice"(uuid, text, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_deal_notice"(uuid, text, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_deal_notice"(uuid, text, boolean) TO "service_role";

REVOKE ALL ON FUNCTION "private"."email_member_invite"(uuid, jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."email_member_invite"(uuid, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_member_invite"(uuid, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_member_invite"(uuid, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "private"."email_student_invite"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."email_student_invite"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_student_invite"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_student_invite"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."post_email_function"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."post_email_function"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."post_email_function"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."post_email_function"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."queue_email"(text, text, jsonb, uuid, text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."queue_email"(text, text, jsonb, uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."queue_email"(text, text, jsonb, uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."queue_email"(text, text, jsonb, uuid, text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."ack_outbound_email"(bigint, uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."ack_outbound_email"(bigint, uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."ack_outbound_email"(bigint, uuid, text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."claim_outbound_emails"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_outbound_emails"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_outbound_emails"(integer) TO "service_role";

REVOKE ALL ON TABLE "public"."outbound_emails" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."outbound_emails" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."outbound_emails" TO "service_role";

CREATE POLICY "outbound_emails: clients no access" ON "public"."outbound_emails"
  FOR ALL
  TO "anon", "authenticated"
  USING (false)
  WITH CHECK (false);

-- Data, not schema (scripts/db-diff-check.ts leaves it out): the queue.
select private.setup_jobs();
