-- ===================================================
-- FUNCTIONS: free passes the su gives by email (owner, 2026-12-18)
-- ===================================================
-- People who want to try DriveRush before they bring schools on get a free
-- pass (3 months unless the su says otherwise). The su types one email;
-- DriveRush emails it; only an account with that confirmed email takes it
-- up, on their own yes (`/free-pass/:inviteId`), and the months go on
-- their own track as free time (private.add_free_time). Every step is in
-- DriveRush's audit trail. Guide: docs/schools/payments.md, Free passes.

-- Queues the free pass's email (sent, or sent again) while it waits.
--
-- Access:  service_role
-- Guard:   none (callers are guarded)
-- Callers: admin_send_free_pass, admin_resend_free_pass
create or replace function private.email_free_pass(p_invite_id uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.queue_email(
    'free_pass_invite', i.email::text,
    jsonb_build_object('inviteId', i.id, 'fullName', i.full_name, 'months', i.months))
    from public.free_pass_invites as i
   where i.id = p_invite_id and i.status = 'pending';
$$;

-- The su emails one person a free pass: p_months (1 to 12) of the whole
-- course, with a note saying why. One waiting free pass per email.
-- Returns the invite.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function private.admin_send_free_pass(
  p_email text,
  p_full_name text,
  p_months integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
  v_note text := btrim(p_note);
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'bad_email' using errcode = 'P0001';
  end if;
  if coalesce(p_months, 0) not between 1 and 12 then
    raise exception 'bad_length' using errcode = 'P0001';
  end if;
  if v_note is null or char_length(v_note) not between 2 and 200 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if v_name is not null and char_length(v_name) > 80 then
    raise exception 'bad_full_name' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.free_pass_invites
              where email = v_email::extensions.citext and status = 'pending') then
    raise exception 'already_invited' using errcode = 'P0001';
  end if;

  insert into public.free_pass_invites (email, full_name, months, note, invited_by)
  values (v_email::extensions.citext, v_name, p_months, v_note, auth.uid())
  returning id into v_id;

  perform private.email_free_pass(v_id);
  perform private.platform_audit('free_pass_sent', jsonb_build_object(
    'invite_id', v_id, 'months', p_months, 'note', v_note));
  return v_id;
end;
$$;

-- Sends a free pass again: open for another 7 days. Only one still waiting;
-- at most 5 sends, 10 minutes apart (private.invite_resend).
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function private.admin_resend_free_pass(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.free_pass_invites;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_invite from public.free_pass_invites where id = p_invite_id for update;
  if v_invite.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_invite.last_sent_at, v_invite.sent_count);
  update public.free_pass_invites
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_invite_id;
  perform private.email_free_pass(p_invite_id);
  perform private.platform_audit('free_pass_resent', jsonb_build_object('invite_id', p_invite_id));
end;
$$;

-- Withdraws a free pass still waiting: its link stops working. No email.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function private.admin_withdraw_free_pass(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.free_pass_invites;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_invite from public.free_pass_invites where id = p_invite_id for update;
  if v_invite.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  update public.free_pass_invites
     set status = 'cancelled', closed_at = now()
   where id = p_invite_id;
  perform private.platform_audit('free_pass_withdrawn', jsonb_build_object('invite_id', p_invite_id));
end;
$$;

-- Every free pass, newest first, for the console: its state (waiting,
-- expired, accepted, withdrawn), who sent it, who took it up and until when
-- their time runs.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function private.admin_free_passes()
returns table (
  invite_id uuid,
  email text,
  full_name text,
  months integer,
  note text,
  state text,
  sent_count integer,
  last_sent_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz,
  closed_at timestamptz,
  invited_by_name text,
  accepted_by uuid,
  accepted_by_name text,
  pass_ends_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select i.id, i.email::text, i.full_name, i.months, i.note,
           case when i.status = 'accepted' then 'accepted'
                when i.status = 'cancelled' then 'withdrawn'
                when i.expires_at <= now() then 'expired'
                else 'waiting' end,
           i.sent_count::integer, i.last_sent_at, i.expires_at, i.created_at, i.closed_at,
           nullif(btrim(ip.full_name), ''),
           i.accepted_by, nullif(btrim(ap.full_name), ''),
           s.ends_at
      from public.free_pass_invites as i
      left join public.profiles as ip on ip.id = i.invited_by
      left join public.profiles as ap on ap.id = i.accepted_by
      left join public.learner_subscriptions as s on s.id = i.subscription_id
     order by i.created_at desc
     limit 500;
end;
$$;

-- One free pass as its link's page shows it to the signed-in caller:
-- whether it is theirs (their confirmed email), its months and state, and
-- otherwise only a hint of the email it went to. Nothing for an unknown id.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   public (the details only when the invite's email is the caller's
--          confirmed email; else its state and a masked email)
-- Callers: /free-pass/:inviteId (session)
create or replace function private.free_pass_for_me(p_invite_id uuid)
returns table (
  for_me boolean,
  email_hint text,
  full_name text,
  months integer,
  state text,
  expires_at timestamptz,
  pass_ends_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.mine,
         left(split_part(i.email::text, '@', 1), 1) || '****@' || split_part(i.email::text, '@', 2),
         case when m.mine then i.full_name end,
         i.months,
         case when i.status = 'accepted' then 'accepted'
              when i.status = 'cancelled' then 'withdrawn'
              when i.expires_at <= now() then 'expired'
              else 'waiting' end,
         i.expires_at,
         case when m.mine then s.ends_at end
    from public.free_pass_invites as i
    cross join lateral (
      select coalesce(i.email = private.my_confirmed_email(), false) as mine
    ) as m
    left join public.learner_subscriptions as s on s.id = i.subscription_id
   where i.id = p_invite_id and auth.uid() is not null;
$$;

-- The caller takes up a free pass sent to their own confirmed email: its
-- months go on their own track, after any pass running there. Returns the
-- pass made.
--
-- Access:  authenticated (the person the free pass is for)
-- Guard:   self (the invite's email is the caller's confirmed email)
-- Callers: /free-pass/:inviteId (session)
create or replace function private.accept_free_pass(p_invite_id uuid)
returns table (subscription_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.free_pass_invites;
  v_sub public.learner_subscriptions;
  v_id uuid;
begin
  select * into v_invite from public.free_pass_invites where id = p_invite_id for update;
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

  v_id := private.add_free_time(v_uid, v_invite.months, 0);
  select * into v_sub from public.learner_subscriptions where id = v_id;
  update public.free_pass_invites
     set status = 'accepted', closed_at = now(), accepted_by = v_uid, subscription_id = v_sub.id
   where id = p_invite_id;

  perform private.platform_audit('free_pass_accepted', jsonb_build_object(
    'invite_id', p_invite_id, 'subscription_id', v_sub.id, 'months', v_invite.months,
    'starts_at', v_sub.starts_at, 'ends_at', v_sub.ends_at), v_uid);
  return query select v_sub.id, v_sub.starts_at, v_sub.ends_at;
end;
$$;

-- ── public wrappers ──────────────────────────────────────────────────────

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function public.admin_send_free_pass(
  p_email text,
  p_full_name text,
  p_months integer,
  p_note text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_send_free_pass(p_email, p_full_name, p_months, p_note);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function public.admin_resend_free_pass(p_invite_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_resend_free_pass(p_invite_id);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function public.admin_withdraw_free_pass(p_invite_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_withdraw_free_pass(p_invite_id);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Free passes page (session)
create or replace function public.admin_free_passes()
returns table (
  invite_id uuid,
  email text,
  full_name text,
  months integer,
  note text,
  state text,
  sent_count integer,
  last_sent_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz,
  closed_at timestamptz,
  invited_by_name text,
  accepted_by uuid,
  accepted_by_name text,
  pass_ends_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_free_passes();
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   public (the private body answers for the caller's email)
-- Callers: /free-pass/:inviteId (session)
create or replace function public.free_pass_for_me(p_invite_id uuid)
returns table (
  for_me boolean,
  email_hint text,
  full_name text,
  months integer,
  state text,
  expires_at timestamptz,
  pass_ends_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.free_pass_for_me(p_invite_id);
$$;

-- Access:  authenticated (the person the free pass is for)
-- Guard:   self (the private body matches the caller's confirmed email)
-- Callers: /free-pass/:inviteId (session)
create or replace function public.accept_free_pass(p_invite_id uuid)
returns table (subscription_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql
security invoker
set search_path = ''
as $$
  select * from private.accept_free_pass(p_invite_id);
$$;

revoke all on function private.email_free_pass(uuid) from public;
revoke all on function private.admin_send_free_pass(text, text, integer, text) from public;
revoke all on function public.admin_send_free_pass(text, text, integer, text) from public;
revoke all on function private.admin_resend_free_pass(uuid) from public;
revoke all on function public.admin_resend_free_pass(uuid) from public;
revoke all on function private.admin_withdraw_free_pass(uuid) from public;
revoke all on function public.admin_withdraw_free_pass(uuid) from public;
revoke all on function private.admin_free_passes() from public;
revoke all on function public.admin_free_passes() from public;
revoke all on function private.free_pass_for_me(uuid) from public;
revoke all on function public.free_pass_for_me(uuid) from public;
revoke all on function private.accept_free_pass(uuid) from public;
revoke all on function public.accept_free_pass(uuid) from public;
grant execute on function private.email_free_pass(uuid) to service_role;
grant execute on function private.admin_send_free_pass(text, text, integer, text) to service_role;
grant execute on function public.admin_send_free_pass(text, text, integer, text) to service_role;
grant execute on function private.admin_resend_free_pass(uuid) to service_role;
grant execute on function public.admin_resend_free_pass(uuid) to service_role;
grant execute on function private.admin_withdraw_free_pass(uuid) to service_role;
grant execute on function public.admin_withdraw_free_pass(uuid) to service_role;
grant execute on function private.admin_free_passes() to service_role;
grant execute on function public.admin_free_passes() to service_role;
grant execute on function private.free_pass_for_me(uuid) to service_role;
grant execute on function public.free_pass_for_me(uuid) to service_role;
grant execute on function private.accept_free_pass(uuid) to service_role;
grant execute on function public.accept_free_pass(uuid) to service_role;

comment on function private.email_free_pass(uuid) is
  'Queues a free pass''s email while it waits.';
comment on function private.admin_send_free_pass(text, text, integer, text) is
  'su: emails one person a free pass (months of the whole course), with a note saying why.';
comment on function public.admin_send_free_pass(text, text, integer, text) is
  'su: emails one person a free pass (months of the whole course), with a note saying why.';
comment on function private.admin_resend_free_pass(uuid) is
  'su: sends a waiting free pass again, open another 7 days.';
comment on function public.admin_resend_free_pass(uuid) is
  'su: sends a waiting free pass again, open another 7 days.';
comment on function private.admin_withdraw_free_pass(uuid) is
  'su: withdraws a waiting free pass.';
comment on function public.admin_withdraw_free_pass(uuid) is
  'su: withdraws a waiting free pass.';
comment on function private.admin_free_passes() is
  'su: every free pass, newest first, with its state and who took it up.';
comment on function public.admin_free_passes() is
  'su: every free pass, newest first, with its state and who took it up.';
comment on function private.free_pass_for_me(uuid) is
  'A free pass as its page shows it to the caller: theirs or not, months, state.';
comment on function public.free_pass_for_me(uuid) is
  'A free pass as its page shows it to the caller: theirs or not, months, state.';
comment on function private.accept_free_pass(uuid) is
  'The caller takes up a free pass sent to their confirmed email: free time on their own track.';
comment on function public.accept_free_pass(uuid) is
  'The caller takes up a free pass sent to their confirmed email: free time on their own track.';
