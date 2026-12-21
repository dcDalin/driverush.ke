-- ===================================================
-- FUNCTIONS: web push (owner, 2026-12-12)
-- ===================================================
-- A phone that allowed notifications is saved here; a notification goes by
-- push instead of email when the person has one (private.push_ready) and
-- the kind's push switch is on (private.notification_switches). The Edge
-- Function notification-emails sends it and says how it went
-- (ack_notification_push): a phone its push service calls gone is deleted,
-- and with no phone left the notification falls back to email when its
-- email switch is on.

-- Whether a person has a phone that takes pushes: saved, and not failing
-- three times in a row.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: private.notify, private.notify_nudges
create or replace function private.push_ready(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.push_subscriptions as s
     where s.user_id = p_user and s.failures < 3
  );
$$;

-- Saves the caller's phone (Allow on the opt-in, and again on each signed-in
-- visit while it stays allowed). The address is the phone's: saved under a
-- new account, it moves to that account. A person keeps their 10 newest.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (the caller's phone)
-- Callers: app/database/notifications/push.ts (session), /api/me/push
create or replace function private.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, seen_at = now(),
        -- New keys are a new subscription: its failures start again.
        failures = case when s.p256dh = excluded.p256dh and s.auth = excluded.auth
                             and s.user_id = excluded.user_id
                        then s.failures else 0 end;
  delete from public.push_subscriptions as s
   where s.user_id = auth.uid()
     and s.id not in (select k.id from public.push_subscriptions as k
                       where k.user_id = auth.uid()
                       order by k.seen_at desc limit 10);
end;
$$;

-- Forgets the caller's phone (notifications turned off there, or signing
-- out, so a shared phone stops hearing for the last account).
--
-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (only the caller's own phone)
-- Callers: app/database/notifications/push.ts (session), /api/me/push
create or replace function private.remove_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions as s
   where s.endpoint = p_endpoint and s.user_id = auth.uid();
end;
$$;

-- The Edge Function says how a push went. Its phones: those that took it
-- (p_ok), failed (p_failed, three in a row and they are not used) or are
-- gone (p_gone, deleted). Then the notification: sent (the message goes),
-- retry (it stays, to be tried again until claim gives up on it), or
-- no_push (no phone took it): push failed, and by email instead when its
-- email switch is on (the message comes straight back as an email).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.ack_notification_push(
  p_msg_id bigint,
  p_notification_id uuid,
  p_state text,
  p_ok uuid[] default '{}',
  p_failed uuid[] default '{}',
  p_gone uuid[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email boolean;
begin
  if p_state not in ('sent', 'retry', 'no_push') then
    raise exception 'bad_state' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_ok), 0) > 0 then
    update public.push_subscriptions
       set last_ok_at = now(), failures = 0
     where id = any (p_ok);
  end if;
  if coalesce(cardinality(p_failed), 0) > 0 then
    update public.push_subscriptions
       set failures = least(failures + 1, 100)
     where id = any (p_failed);
  end if;
  if coalesce(cardinality(p_gone), 0) > 0 then
    delete from public.push_subscriptions where id = any (p_gone);
  end if;

  if p_state = 'sent' then
    update public.notifications set push_state = 'sent' where id = p_notification_id;
    perform pgmq.delete('notification_emails', p_msg_id);
  elsif p_state = 'no_push' then
    select s.email and not private.emails_off_for(n.recipient_id) into v_email
      from public.notifications as n
      cross join lateral private.notification_switches(n.recipient_id, n.kind, n.school_id) as s
     where n.id = p_notification_id;
    update public.notifications
       set push_state = 'failed',
           email_state = case when coalesce(v_email, false) then 'queued' else email_state end
     where id = p_notification_id and push_state = 'queued';
    if coalesce(v_email, false) then
      -- Back at once, to be claimed as an email.
      perform pgmq.set_vt('notification_emails', p_msg_id, 0);
    else
      perform pgmq.delete('notification_emails', p_msg_id);
    end if;
  end if;
end;
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (the caller's phone)
-- Callers: app/database/notifications/push.ts (session)
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.save_push_subscription(p_endpoint, p_p256dh, p_auth, p_user_agent);
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (only the caller's own phone)
-- Callers: app/database/notifications/push.ts (session)
create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.remove_push_subscription(p_endpoint);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.ack_notification_push(
  p_msg_id bigint,
  p_notification_id uuid,
  p_state text,
  p_ok uuid[] default '{}',
  p_failed uuid[] default '{}',
  p_gone uuid[] default '{}'
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.ack_notification_push(p_msg_id, p_notification_id, p_state, p_ok, p_failed, p_gone);
$$;

revoke all on function private.push_ready(uuid) from public;
revoke all on function private.save_push_subscription(text, text, text, text) from public;
revoke all on function private.remove_push_subscription(text) from public;
revoke all on function private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) from public;
revoke all on function public.save_push_subscription(text, text, text, text) from public;
revoke all on function public.remove_push_subscription(text) from public;
revoke all on function public.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) from public;
grant execute on function private.push_ready(uuid) to service_role;
grant execute on function private.save_push_subscription(text, text, text, text) to service_role;
grant execute on function private.remove_push_subscription(text) to service_role;
grant execute on function private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) to service_role;
grant execute on function public.save_push_subscription(text, text, text, text) to service_role;
grant execute on function public.remove_push_subscription(text) to service_role;
grant execute on function public.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) to service_role;

comment on function private.push_ready(uuid) is
  'Whether a person has a phone that takes pushes (saved, not failing three times running).';
comment on function private.save_push_subscription(text, text, text, text) is
  'Saves the caller''s phone for web push (moves to them if another account had it); keeps their 10 newest.';
comment on function private.remove_push_subscription(text) is
  'Forgets the caller''s phone for web push.';
comment on function private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) is
  'How a push went: phones ok, failed or gone; sent, retry, or no phone took it (then email, if on).';
comment on function public.save_push_subscription(text, text, text, text) is
  'The app''s way in to save_push_subscription.';
comment on function public.remove_push_subscription(text) is
  'The app''s way in to remove_push_subscription.';
comment on function public.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) is
  'The Edge Function''s way in to ack_notification_push (service role only).';
