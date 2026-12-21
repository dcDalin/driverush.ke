-- ===================================================
-- The emails DriveRush sends itself (owner, 2026-12-09)
-- ===================================================
-- The change that causes an email queues it in its own transaction
-- (private.queue_email): a row in public.outbound_emails with everything
-- the words need, and a message on the pgmq queue `outbound_emails`. The
-- first email of a transaction wakes the Edge Function `notification-emails`
-- through pg_net, whose request only leaves once the transaction commits, so
-- a change that fails sends nothing and one that lands is mailed in seconds.
-- The minute job (private.kick_notification_emails) sends whatever is left.
--
-- What each kind says lives in `supabase/functions/_shared/emails/outbound.ts`
-- (its params are checked there with zod).
-- ===================================================

-- Posts to the email function with the secret from Vault. Not set up (no
-- secret, a stack without functions): nothing, quietly.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.kick_notification_emails, private.queue_email
create or replace function private.post_email_function()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Queues one email: who to, what kind, the words' params, the school it is
-- about (for the trail), and a key for an email sent once ever (a second
-- with the same key is dropped). No address, nothing. The first email of a
-- transaction wakes the function once the transaction commits.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; callers are guarded functions)
-- Callers: the functions that make a change worth an email
create or replace function private.queue_email(
  p_kind text,
  p_to text,
  p_params jsonb,
  p_school_id uuid default null,
  p_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_off boolean;
begin
  if nullif(btrim(coalesce(p_to, '')), '') is null then
    return null;
  end if;
  -- An address that unsubscribed from all emails (owner, 2026-12-21) gets
  -- only the essential ones; the row stays as the trail, never sent.
  v_off := not private.essential_email(p_kind) and private.email_address_unsubscribed(p_to);
  insert into public.outbound_emails (kind, to_email, params, school_id, dedupe_key, state)
  values (p_kind, lower(btrim(p_to))::extensions.citext, coalesce(p_params, '{}'::jsonb), p_school_id, p_key,
          case when v_off then 'unsubscribed' else 'queued' end)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  if v_id is null or v_off then
    return v_id;
  end if;
  perform pgmq.send('outbound_emails', jsonb_build_object('email_id', v_id));
  if coalesce(current_setting('driverush.emails_woken', true), '') = '' then
    perform set_config('driverush.emails_woken', 'yes', true);
    perform private.post_email_function();
  end if;
  return v_id;
end;
$$;

-- A student's invite (sent, or sent again): to the invite's email, with the
-- school and branch, unless it is no longer waiting or the learner said no
-- (that stays private: the school is never told).
--
-- Access:  service_role
-- Guard:   none (callers are guarded)
-- Callers: school_add_student, school_resend_student_invite
create or replace function private.email_student_invite(p_link_id uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.queue_email(
    'student_invite', l.email::text,
    jsonb_build_object('school', s.name, 'branch', b.name, 'linkId', l.id),
    l.school_id)
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id
    left join public.school_branches as b on b.id = l.branch_id
   where l.id = p_link_id and l.status = 'pending'
     and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id);
$$;

-- An invite onto a school's team (owner or admin): to the invite's email.
-- An owner's may say what DriveRush set up and what is left (p_setup, at a
-- first hand-over); an admin's names their branches.
--
-- Access:  service_role
-- Guard:   none (callers are guarded)
-- Callers: school_add_admin, school_resend_member_invite, admin_create_school, admin_hand_over_school
create or replace function private.email_member_invite(p_invite_id uuid, p_setup jsonb default null)
returns uuid
language sql
security definer
set search_path = ''
as $$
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
$$;

-- A school's deal to its owner, with the facts its words and agreement PDF
-- need. Marked notified once sent (private.ack_outbound_email).
--
-- Access:  service_role
-- Guard:   none (callers are guarded)
-- Callers: admin_create_school, admin_hand_over_school, admin_set_school_deal
create or replace function private.email_deal_notice(p_deal_id uuid, p_to text, p_first boolean)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.queue_email(
    'deal_notice', p_to,
    jsonb_build_object(
      'dealId', d.id, 'schoolId', s.id, 'school', s.name, 'slug', s.slug,
      'percent', d.driverush_percent, 'livePercent', d.live_percent,
      'startsOn', d.starts_on, 'endsOn', d.ends_on,
      'note', d.note, 'createdAt', d.created_at, 'first', p_first,
      'minPriceKes', private.school_min_price(s.id),
      'priceKes', (select ps.price_kes from public.school_payment_settings as ps where ps.school_id = s.id)),
    s.id)
    from public.school_deals as d
    join public.schools as s on s.id = d.school_id
   where d.id = p_deal_id;
$$;

-- A school's payout bank changed, or someone asked to change it (owner,
-- 2026-12-15): to every owner of the school, so a hijacked owner account or
-- a mistaken change by DriveRush cannot quietly send the school's money
-- elsewhere. p_state is 'requested' (an owner sent a bank; DriveRush checks
-- it first) or 'set' (the su set it, live now). p_bank is the masked label
-- (bank and last four digits), never an account number. Returns how many
-- were queued.
--
-- Access:  service_role
-- Guard:   none (callers are guarded)
-- Callers: school_request_bank, admin_set_school_payments
create or replace function private.email_bank_change(
  p_school_id uuid,
  p_state text,
  p_bank text,
  p_account_name text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_to record;
begin
  if p_state not in ('requested', 'set') then
    raise exception 'bad_state' using errcode = '22023';
  end if;
  for v_to in
    select u.email::text as email, s.name
      from public.school_members as m
      join auth.users as u on u.id = m.user_id
      join public.schools as s on s.id = m.school_id
     where m.school_id = p_school_id and m.role = 'owner'
     order by m.created_at, m.id
  loop
    if private.queue_email('bank_change', v_to.email,
         jsonb_build_object(
           'school', v_to.name, 'schoolId', p_school_id,
           'bank', coalesce(nullif(btrim(coalesce(p_bank, '')), ''), 'a bank'),
           'accountName', nullif(btrim(coalesce(p_account_name, '')), ''),
           'state', p_state, 'at', now()),
         p_school_id) is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- The Edge Function takes up to p_batch waiting emails (hidden from others
-- for two minutes while it sends). One read five times without being sent
-- is given up (archived, the row marked failed), so one bad address never
-- blocks the queue.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.claim_outbound_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  email_id uuid,
  kind text,
  to_email text,
  params jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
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
    -- Unsubscribed since it was queued (owner, 2026-12-21): not sent.
    update public.outbound_emails as e set state = 'unsubscribed'
     where e.id = v_id and e.state = 'queued'
       and not private.essential_email(e.kind)
       and private.email_address_unsubscribed(e.to_email::text);
    if found then
      perform pgmq.delete('outbound_emails', v_msg.msg_id);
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
$$;

-- The Edge Function says how one went: sent (the message goes; a deal's
-- notice is marked sent) or retry (it stays until claim gives up on it).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.ack_outbound_email(p_msg_id bigint, p_email_id uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.claim_outbound_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  email_id uuid,
  kind text,
  to_email text,
  params jsonb
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.claim_outbound_emails(p_batch);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.ack_outbound_email(p_msg_id bigint, p_email_id uuid, p_state text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.ack_outbound_email(p_msg_id, p_email_id, p_state);
$$;

revoke all on function private.post_email_function() from public;
revoke all on function private.queue_email(text, text, jsonb, uuid, text) from public;
revoke all on function private.email_student_invite(uuid) from public;
revoke all on function private.email_member_invite(uuid, jsonb) from public;
revoke all on function private.email_deal_notice(uuid, text, boolean) from public;
revoke all on function private.email_bank_change(uuid, text, text, text) from public;
revoke all on function private.claim_outbound_emails(integer) from public;
revoke all on function private.ack_outbound_email(bigint, uuid, text) from public;
revoke all on function public.claim_outbound_emails(integer) from public, anon, authenticated;
revoke all on function public.ack_outbound_email(bigint, uuid, text) from public, anon, authenticated;
grant execute on function private.post_email_function() to service_role;
grant execute on function private.queue_email(text, text, jsonb, uuid, text) to service_role;
grant execute on function private.email_student_invite(uuid) to service_role;
grant execute on function private.email_member_invite(uuid, jsonb) to service_role;
grant execute on function private.email_deal_notice(uuid, text, boolean) to service_role;
grant execute on function private.email_bank_change(uuid, text, text, text) to service_role;
grant execute on function private.claim_outbound_emails(integer) to service_role;
grant execute on function private.ack_outbound_email(bigint, uuid, text) to service_role;
grant execute on function public.claim_outbound_emails(integer) to service_role;
grant execute on function public.ack_outbound_email(bigint, uuid, text) to service_role;

comment on function private.post_email_function() is 'Wakes the email Edge Function (Vault''s URL and secret); nothing when not set up.';
comment on function private.queue_email(text, text, jsonb, uuid, text) is 'Queues one of DriveRush''s own emails in the caller''s transaction and wakes the sender once it commits.';
comment on function private.email_student_invite(uuid) is 'Queues a student''s invite email, unless it no longer waits or the learner said no.';
comment on function private.email_member_invite(uuid, jsonb) is 'Queues an owner''s or admin''s team invite email.';
comment on function private.email_deal_notice(uuid, text, boolean) is 'Queues a school''s deal notice (with its agreement PDF) to its owner.';
comment on function private.email_bank_change(uuid, text, text, text) is 'Queues a bank change (sent by an owner, or set by DriveRush) to every owner of the school.';
comment on function private.claim_outbound_emails(integer) is 'A batch of waiting outbound emails for the Edge Function; gives up on one read five times.';
comment on function private.ack_outbound_email(bigint, uuid, text) is 'Marks an outbound email sent (a deal notice: notified) or leaves it to retry.';
comment on function public.claim_outbound_emails(integer) is 'The Edge Function''s way in to claim_outbound_emails (service role).';
comment on function public.ack_outbound_email(bigint, uuid, text) is 'The Edge Function''s way in to ack_outbound_email (service role).';
