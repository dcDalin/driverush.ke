-- ===================================================
-- Unsubscribe from all emails (owner, 2026-12-21)
-- ===================================================
-- People wrote in asking for no more emails. Every email DriveRush sends
-- now carries a clear "Unsubscribe from all emails" (a signed link to
-- /account/notifications/unsubscribe, and the RFC 8058 header for a mail
-- app's own button), and notification settings has one switch for all of
-- them. Both write public.email_unsubscribes; everything that queues or
-- claims an email asks the helpers here first.
-- ===================================================

-- The emails that still go to an address that unsubscribed: what a school's
-- owner must know about its money and its agreement with DriveRush (the
-- deal, a bank decision, a bank change). Mirrored by ESSENTIAL_OUTBOUND in
-- supabase/functions/_shared/emails/outbound.ts.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.queue_email, private.claim_outbound_emails
create or replace function private.essential_email(p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in ('deal_notice', 'bank_decision', 'bank_change');
$$;

-- Whether an address asked for no more email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.queue_email, private.claim_outbound_emails
create or replace function private.email_address_unsubscribed(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.email_unsubscribes as e
     where e.email = lower(btrim(coalesce(p_email, '')))::extensions.citext
  );
$$;

-- Whether a person's address (their account's email) asked for no more email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.notify, the nudges, ack_notification_push, claim_notification_emails
create or replace function private.emails_off_for(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from auth.users as u
      join public.email_unsubscribes as e on e.email = lower(u.email::text)::extensions.citext
     where u.id = p_user
  );
$$;

-- The address a signed unsubscribe link speaks for: a person's account
-- email (a notification's link), or the address one of DriveRush's own
-- emails went to (its row in outbound_emails). Null when neither is found.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.link_emails_off, private.set_link_emails
create or replace function private.link_email_address(p_user uuid, p_mail uuid)
returns extensions.citext
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select lower(u.email::text)::extensions.citext from auth.users as u where u.id = p_user),
    (select lower(o.to_email::text)::extensions.citext from public.outbound_emails as o where o.id = p_mail)
  );
$$;

-- Whether the address behind a signed link is unsubscribed (null: the link
-- names no address we know).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/unsubscribe (server)
create or replace function private.link_emails_off(p_user uuid, p_mail uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when a.email is null then null
              else exists (select 1 from public.email_unsubscribes as e where e.email = a.email) end
    from (select private.link_email_address(p_user, p_mail) as email) as a;
$$;

-- Unsubscribes the address behind a signed link from every email (p_off),
-- or turns its emails back on. Returns whether it is now off, or null when
-- the link names no address we know.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/unsubscribe (server)
create or replace function private.set_link_emails(p_user uuid, p_mail uuid, p_off boolean, p_source text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := private.link_email_address(p_user, p_mail);
begin
  if v_email is null then
    return null;
  end if;
  if p_source not in ('link', 'mail_app') then
    raise exception 'bad_source' using errcode = '22023';
  end if;
  if coalesce(p_off, true) then
    insert into public.email_unsubscribes (email, source)
    values (v_email, p_source)
    on conflict (email) do nothing;
    return true;
  end if;
  delete from public.email_unsubscribes where email = v_email;
  return false;
end;
$$;

-- Whether the caller's emails are all off (the settings switch).
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own address)
-- Callers: /account/notifications/settings (session)
create or replace function private.my_emails_off()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.emails_off_for(auth.uid());
$$;

-- Turns every email to the caller's address off, or back on.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own address)
-- Guard:   self (the caller's own address)
-- Callers: /account/notifications/settings (session)
create or replace function private.set_my_emails(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select lower(u.email::text)::extensions.citext into v_email from auth.users as u where u.id = auth.uid();
  if v_email is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_on, true) then
    delete from public.email_unsubscribes where email = v_email;
  else
    insert into public.email_unsubscribes (email, source)
    values (v_email, 'settings')
    on conflict (email) do nothing;
  end if;
end;
$$;

-- Public wrappers (security invoker).

-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/unsubscribe (server)
create or replace function public.link_emails_off(p_user uuid, p_mail uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.link_emails_off(p_user, p_mail);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/unsubscribe (server)
create or replace function public.set_link_emails(p_user uuid, p_mail uuid, p_off boolean, p_source text)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.set_link_emails(p_user, p_mail, p_off, p_source);
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own address)
-- Callers: /account/notifications/settings (session)
create or replace function public.my_emails_off()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.my_emails_off();
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own address)
-- Guard:   self (the caller's own address)
-- Callers: /account/notifications/settings (session)
create or replace function public.set_my_emails(p_on boolean)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_my_emails(p_on);
$$;

revoke all on function private.essential_email(text) from public;
revoke all on function private.email_address_unsubscribed(text) from public;
revoke all on function private.emails_off_for(uuid) from public;
revoke all on function private.link_email_address(uuid, uuid) from public;
revoke all on function private.link_emails_off(uuid, uuid) from public;
revoke all on function public.link_emails_off(uuid, uuid) from public;
revoke all on function private.set_link_emails(uuid, uuid, boolean, text) from public;
revoke all on function public.set_link_emails(uuid, uuid, boolean, text) from public;
revoke all on function private.my_emails_off() from public;
revoke all on function public.my_emails_off() from public;
revoke all on function private.set_my_emails(boolean) from public;
revoke all on function public.set_my_emails(boolean) from public;
grant execute on function private.essential_email(text) to service_role;
grant execute on function private.email_address_unsubscribed(text) to service_role;
grant execute on function private.emails_off_for(uuid) to service_role;
grant execute on function private.link_email_address(uuid, uuid) to service_role;
grant execute on function private.link_emails_off(uuid, uuid) to service_role;
grant execute on function public.link_emails_off(uuid, uuid) to service_role;
grant execute on function private.set_link_emails(uuid, uuid, boolean, text) to service_role;
grant execute on function public.set_link_emails(uuid, uuid, boolean, text) to service_role;
grant execute on function private.my_emails_off() to service_role;
grant execute on function public.my_emails_off() to service_role;
grant execute on function private.set_my_emails(boolean) to service_role;
grant execute on function public.set_my_emails(boolean) to service_role;

comment on function private.essential_email(text) is 'The emails an unsubscribed address still gets: a school''s deal and bank.';
comment on function private.email_address_unsubscribed(text) is 'Whether an address asked for no more DriveRush email.';
comment on function private.emails_off_for(uuid) is 'Whether a person''s account email asked for no more DriveRush email.';
comment on function private.link_email_address(uuid, uuid) is 'The address a signed unsubscribe link speaks for.';
comment on function private.link_emails_off(uuid, uuid) is 'Whether the address behind a signed unsubscribe link is unsubscribed.';
comment on function public.link_emails_off(uuid, uuid) is 'The server''s way in to link_emails_off (service role only).';
comment on function private.set_link_emails(uuid, uuid, boolean, text) is 'Unsubscribes the address behind a signed link from every email, or turns them back on.';
comment on function public.set_link_emails(uuid, uuid, boolean, text) is 'The server''s way in to set_link_emails (service role only).';
comment on function private.my_emails_off() is 'Whether the caller''s emails are all off.';
comment on function public.my_emails_off() is 'Whether the caller''s emails are all off.';
comment on function private.set_my_emails(boolean) is 'Turns every email to the caller''s address off or back on.';
comment on function public.set_my_emails(boolean) is 'Turns every email to the caller''s address off or back on.';
