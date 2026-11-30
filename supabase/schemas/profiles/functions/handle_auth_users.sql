-- ===================================================
-- FUNCTIONS: keeping profiles in step with auth.users
-- ===================================================

-- A new account gets its profile, the `user` role and its own progress
-- track (owner, 2026-11-30). If it arrives
-- confirmed (Google, or created confirmed by an admin), invites match now.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on auth.users
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), ''),
    -- Only an https picture (Google's); anything else is left out.
    case when char_length(new.raw_user_meta_data ->> 'avatar_url') <= 2048
              and (new.raw_user_meta_data ->> 'avatar_url') ~ '^https://[^\s]+$'
         then new.raw_user_meta_data ->> 'avatar_url' end
  );

  insert into public.user_roles (user_id, role) values (new.id, 'user');
  perform private.ensure_own_track(new.id);
  -- No school is joined at sign-up (owner, 2026-11-30): owner and admin
  -- invites wait for the person to accept them (school_accept_member_invite),
  -- as a learner's do.
  return new;
end;
$$;

-- An email changed: the profile follows. (Invites for the address wait to
-- be accepted, owner 2026-11-30.)
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on auth.users
create or replace function private.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;
revoke all on function private.handle_auth_user_updated() from public;
grant execute on function private.handle_new_user() to service_role;
grant execute on function private.handle_auth_user_updated() to service_role;

comment on function private.handle_new_user() is
  'Trigger: a new account gets a profile, the user role and its own track; a confirmed one matches its invites.';
comment on function private.handle_auth_user_updated() is
  'Trigger: keeps profiles.email in step and matches invites when an email is confirmed.';
