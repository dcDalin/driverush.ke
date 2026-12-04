-- ===================================================
-- FUNCTIONS: promotions (exclusive liveries and ads)
-- ===================================================
-- Staff write advertisers, promos and placements directly (row level
-- security: private.is_staff), like school liveries. The rules a row alone
-- cannot hold live in triggers here: at most 5 exclusive liveries live at
-- once (`livery_cap`), a promotion switched on only when it has its
-- pictures (`promo_incomplete`), never deleted once it has been on
-- (`promo_was_live`), and every change written to promo_audit_events.
--
-- active_promos() is the one thing the app reads: the promotions shown now,
-- public fields and bucket-qualified media paths only.

-- How many exclusive liveries may be live at the same moment (owner,
-- 2026-12-03). Mirrored by LIVERY_CAP in app/lib/promos/types.ts.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promos_before_write
create or replace function private.promo_livery_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 5;
$$;

-- The media key a slot draws.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promo_ready, private.active_promos
create or replace function private.promo_slot_media(p_slot public.promo_slot)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_slot
    when 'billboard' then 'billboard'
    when 'shop_board' then 'shop_board'
    when 'roof_board' then 'top_board'
    when 'board_room_banner' then 'banner'
    when 'lesson_card' then 'logo'
  end;
$$;

-- A { path, ... } reference with its path prefixed by its bucket, or null.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promo_media_out
create or replace function private.promo_ref_out(p_ref jsonb, p_bucket text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_ref) = 'object' and p_ref ? 'path'
    then p_ref || jsonb_build_object('path', p_bucket || '/' || (p_ref ->> 'path'))
  end;
$$;

-- A promotion's pictures as the app draws them: every path prefixed by its
-- bucket (`promo-media/...` or, for use_school_livery, the school's
-- `school-media/...` wrap and roof board).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.active_promos, private.promo_ready
create or replace function private.promo_media_out(p_promo public.promos)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with school_livery as (
    select l.paint -> 'saloon' as wrap, l.top_board
      from public.advertisers as a
      join public.school_liveries as l on l.school_id = a.school_id and l.status = 'live'
     where p_promo.use_school_livery and a.id = p_promo.advertiser_id
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'wrap', case
      when p_promo.use_school_livery then (
        select jsonb_build_object('hi', 'school-media/' || (sl.wrap ->> 'hi'), 'lo', 'school-media/' || (sl.wrap ->> 'lo'))
          from school_livery as sl where sl.wrap ? 'hi' and sl.wrap ? 'lo')
      when p_promo.media ? 'wrap' then jsonb_build_object(
        'hi', 'promo-media/' || (p_promo.media #>> '{wrap,hi}'),
        'lo', 'promo-media/' || (p_promo.media #>> '{wrap,lo}'))
    end,
    'top_board', case
      when p_promo.use_school_livery then (
        select private.promo_ref_out(sl.top_board, 'school-media') from school_livery as sl)
      else private.promo_ref_out(p_promo.media -> 'top_board', 'promo-media')
    end,
    'billboard', private.promo_ref_out(p_promo.media -> 'billboard', 'promo-media'),
    'shop_board', private.promo_ref_out(p_promo.media -> 'shop_board', 'promo-media'),
    'logo', private.promo_ref_out(p_promo.media -> 'logo', 'promo-media'),
    'banner', private.promo_ref_out(p_promo.media -> 'banner', 'promo-media')
  )) || coalesce((
    -- The other vehicles' wraps (wrap_hatchback, wrap_suv, ...), a company's
    -- own; a school's promotion wears the school's whole livery in the app.
    select jsonb_object_agg(k, jsonb_build_object(
             'hi', 'promo-media/' || (p_promo.media -> k ->> 'hi'),
             'lo', 'promo-media/' || (p_promo.media -> k ->> 'lo')))
      from jsonb_object_keys(p_promo.media) as k
     where k like 'wrap\_%' and not p_promo.use_school_livery
  ), '{}'::jsonb);
$$;

-- Ready to be switched on: a livery has a saloon wrap (its own, or the
-- school's live one); an ad has a placement switched on with its picture.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promos_before_write
create or replace function private.promo_ready(p_promo public.promos)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_promo.kind
    when 'livery' then private.promo_media_out(p_promo) ? 'wrap'
    else exists (
      select 1 from public.promo_placements as pl
       where pl.promo_id = p_promo.id and pl.active
         and p_promo.media ? private.promo_slot_media(pl.slot)
    )
  end;
$$;

-- Access:  anon (anyone, guests included)
-- Guard:   public (only promotions shown now; never the deal or contacts)
-- Callers: web root loader and /api/promos (server, cached)
create or replace function private.active_promos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.j order by x.weight desc, x.title), '[]'::jsonb)
    from (
      select p.weight, p.title, jsonb_build_object(
          'id', p.id,
          'slug', p.slug,
          'kind', p.kind,
          'title', p.title,
          'colours', jsonb_build_object('paint', p.paint, 'ink', p.ink),
          'weight', p.weight,
          'media', m.media,
          'placements', pl.slots,
          'school', s.school
        ) as j
        from public.promos as p
        join public.advertisers as a on a.id = p.advertiser_id
        cross join lateral (select private.promo_media_out(p) as media) as m
        cross join lateral (
          select coalesce(jsonb_agg(x.slot order by x.slot), '[]'::jsonb) as slots
            from public.promo_placements as x
           where x.promo_id = p.id and x.active
             and m.media ? private.promo_slot_media(x.slot)
        ) as pl
        cross join lateral (
          select case when a.kind = 'school' then (
            select jsonb_build_object('slug', sc.slug, 'name', sc.name)
              from public.schools as sc where sc.id = a.school_id
          ) end as school
        ) as s
       where p.active
         and p.archived_at is null
         and a.archived_at is null
         and p.starts_at <= now()
         and (p.ends_at is null or p.ends_at > now())
         and case p.kind
               when 'livery' then m.media ? 'wrap'
               else jsonb_array_length(pl.slots) > 0
             end
    ) as x;
$$;

-- Access:  anon (anyone, guests included)
-- Guard:   public (the private body returns only public data)
-- Callers: web root loader and /api/promos (server, cached)
create or replace function public.active_promos()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.active_promos();
$$;

-- ── Triggers ───────────────────────────────────────────────────────────

-- Before a promotion is written: archiving switches it off; a school's
-- livery may be lent only to that school's own promotion; switching on
-- needs its pictures and a live advertiser, and stamps first_active_at;
-- and no moment may have more than 5 exclusive liveries live
-- (`livery_cap`), counting every livery switched on, not archived and not
-- yet over whose dates meet this one's.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promos
create or replace function private.promos_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adv public.advertisers;
  v_from timestamptz;
  v_at timestamptz;
  v_live integer;
begin
  if new.archived_at is not null then
    new.active := false;
  end if;
  if tg_op = 'UPDATE' and (new.kind <> old.kind or new.advertiser_id <> old.advertiser_id) then
    raise exception 'promo_fixed' using errcode = 'P0001',
      detail = 'A promotion keeps its kind and advertiser.';
  end if;
  select * into v_adv from public.advertisers where id = new.advertiser_id;
  if new.use_school_livery and v_adv.kind is distinct from 'school' then
    raise exception 'not_school_advertiser' using errcode = 'P0001',
      detail = 'Only a school''s own promotion can wear its livery.';
  end if;

  if new.active and (tg_op = 'INSERT' or not old.active) then
    if v_adv.archived_at is not null then
      raise exception 'advertiser_archived' using errcode = 'P0001';
    end if;
    if not private.promo_ready(new) then
      raise exception 'promo_incomplete' using errcode = 'P0001',
        detail = 'A livery needs its car wrap; an ad needs a place switched on with its picture.';
    end if;
    new.first_active_at := coalesce(new.first_active_at, now());
  end if;

  if new.kind = 'livery' and new.active and (new.ends_at is null or new.ends_at > now()) then
    -- One writer at a time decides, so two can't both take the last place.
    perform pg_advisory_xact_lock(hashtext('public.promos: livery cap'));
    v_from := greatest(new.starts_at, now());
    -- The most liveries live at once happens at the start of one of them.
    for v_at in
      select v_from
      union
      select p.starts_at
        from public.promos as p
       where p.id <> new.id and p.kind = 'livery' and p.active and p.archived_at is null
         and p.starts_at > v_from and (new.ends_at is null or p.starts_at < new.ends_at)
    loop
      select count(*) into v_live
        from public.promos as p
       where p.id <> new.id and p.kind = 'livery' and p.active and p.archived_at is null
         and p.starts_at <= v_at and (p.ends_at is null or p.ends_at > v_at);
      if v_live >= private.promo_livery_cap() then
        raise exception 'livery_cap' using errcode = 'P0001',
          detail = format('%s exclusive liveries are live on %s.', v_live, v_at::date),
          hint = 'Switch one off or archive it first.';
      end if;
    end loop;
  end if;
  return new;
end;
$$;

-- A promotion that has been switched on is archived, never deleted.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promos
create or replace function private.promos_before_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.first_active_at is not null then
    raise exception 'promo_was_live' using errcode = 'P0001',
      detail = 'It has been on: archive it instead.';
  end if;
  return old;
end;
$$;

-- The columns that changed, as { from, to } objects (updated_at left out).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.audit_promo_change, private.audit_advertiser_change
create or replace function private.promo_row_changes(p_old jsonb, p_new jsonb)
returns table (from_values jsonb, to_values jsonb)
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(n.key, o.value), '{}'::jsonb),
         coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
    from jsonb_each(coalesce(p_new, '{}'::jsonb)) as n
    full join jsonb_each(coalesce(p_old, '{}'::jsonb)) as o on o.key = n.key
   where n.key is not null
     and n.key not in ('updated_at', 'created_at', 'created_by')
     and n.value is distinct from o.value;
$$;

-- Writes an advertiser's change to the promotions audit.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on advertisers
create or replace function private.audit_advertiser_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from jsonb;
  v_to jsonb;
  v_action public.promo_audit_action;
begin
  select c.from_values, c.to_values into v_from, v_to
    from private.promo_row_changes(
      case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new)) as c;
  if tg_op = 'INSERT' then
    v_action := 'advertiser_created';
  elsif v_to = '{}'::jsonb then
    return null;
  elsif new.archived_at is distinct from old.archived_at then
    v_action := case when new.archived_at is null then 'advertiser_restored' else 'advertiser_archived' end;
  else
    v_action := 'advertiser_edited';
  end if;
  insert into public.promo_audit_events (advertiser_id, actor_id, action, from_values, to_values)
  values (new.id, auth.uid(), v_action, v_from, v_to);
  -- Archiving an advertiser switches its promotions off (and so audits each).
  if tg_op = 'UPDATE' and v_action = 'advertiser_archived' then
    update public.promos set active = false where advertiser_id = new.id and active;
  end if;
  return null;
end;
$$;

-- Writes a promotion's change to the promotions audit: one row per write,
-- named by what matters most (archived or restored, switched on or off,
-- media, any other edit), with every changed column from and to.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promos
create or replace function private.audit_promo_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from jsonb;
  v_to jsonb;
  v_action public.promo_audit_action;
begin
  if tg_op = 'DELETE' then
    insert into public.promo_audit_events (promo_id, advertiser_id, actor_id, action, from_values)
    values (old.id, old.advertiser_id, auth.uid(), 'promo_deleted',
            jsonb_build_object('slug', old.slug, 'title', old.title, 'kind', old.kind));
    return null;
  end if;
  select c.from_values, c.to_values into v_from, v_to
    from private.promo_row_changes(
      case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new)) as c;
  if tg_op = 'INSERT' then
    v_action := 'promo_created';
  elsif v_to = '{}'::jsonb then
    return null;
  elsif new.archived_at is distinct from old.archived_at then
    v_action := case when new.archived_at is null then 'promo_restored' else 'promo_archived' end;
  elsif new.active <> old.active then
    v_action := case when new.active then 'promo_activated' else 'promo_deactivated' end;
  elsif new.media is distinct from old.media then
    v_action := 'promo_media_changed';
  else
    v_action := 'promo_edited';
  end if;
  insert into public.promo_audit_events (promo_id, advertiser_id, actor_id, action, from_values, to_values)
  values (new.id, new.advertiser_id, auth.uid(), v_action, v_from, v_to);
  return null;
end;
$$;

-- Writes a placement switched on or off to the promotions audit. A
-- placement leaving with its promotion (deleted) is not written again.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promo_placements
create or replace function private.audit_promo_placement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_promo_id uuid := case when tg_op = 'DELETE' then old.promo_id else new.promo_id end;
  v_slot public.promo_slot := case when tg_op = 'DELETE' then old.slot else new.slot end;
  v_was boolean := case when tg_op = 'INSERT' then false else old.active end;
  v_now boolean := case when tg_op = 'DELETE' then false else new.active end;
  v_advertiser_id uuid;
begin
  if v_was = v_now then
    return null;
  end if;
  select advertiser_id into v_advertiser_id from public.promos where id = v_promo_id;
  if v_advertiser_id is null then
    return null;
  end if;
  insert into public.promo_audit_events (promo_id, advertiser_id, actor_id, action, from_values, to_values)
  values (v_promo_id, v_advertiser_id, auth.uid(),
          case when v_now then 'placement_on' else 'placement_off' end::public.promo_audit_action,
          jsonb_build_object('slot', v_slot, 'active', v_was),
          jsonb_build_object('slot', v_slot, 'active', v_now));
  return null;
end;
$$;

revoke all on function private.promo_livery_cap() from public;
revoke all on function private.promo_slot_media(public.promo_slot) from public;
revoke all on function private.promo_ref_out(jsonb, text) from public;
revoke all on function private.promo_media_out(public.promos) from public;
revoke all on function private.promo_ready(public.promos) from public;
revoke all on function private.active_promos() from public;
revoke all on function public.active_promos() from public;
revoke all on function private.promos_before_write() from public;
revoke all on function private.promos_before_delete() from public;
revoke all on function private.promo_row_changes(jsonb, jsonb) from public;
revoke all on function private.audit_advertiser_change() from public;
revoke all on function private.audit_promo_change() from public;
revoke all on function private.audit_promo_placement() from public;
grant execute on function private.promo_livery_cap() to service_role;
grant execute on function private.promo_slot_media(public.promo_slot) to service_role;
grant execute on function private.promo_ref_out(jsonb, text) to service_role;
grant execute on function private.promo_media_out(public.promos) to service_role;
grant execute on function private.promo_ready(public.promos) to service_role;
grant execute on function private.active_promos() to service_role;
grant execute on function public.active_promos() to service_role;
grant execute on function private.promos_before_write() to service_role;
grant execute on function private.promos_before_delete() to service_role;
grant execute on function private.promo_row_changes(jsonb, jsonb) to service_role;
grant execute on function private.audit_advertiser_change() to service_role;
grant execute on function private.audit_promo_change() to service_role;
grant execute on function private.audit_promo_placement() to service_role;

comment on function private.promo_livery_cap() is
  'How many exclusive liveries may be live at the same moment: 5 (owner, 2026-12-03).';
comment on function private.promo_slot_media(public.promo_slot) is
  'The media key an ad slot draws (billboard, shop_board, top_board, banner, logo).';
comment on function private.promo_ref_out(jsonb, text) is
  'A { path, ... } media reference with its path prefixed by its bucket.';
comment on function private.promo_media_out(public.promos) is
  'A promotion''s pictures with bucket-qualified paths; a school''s livery promotion may wear the school''s live wrap and roof board.';
comment on function private.promo_ready(public.promos) is
  'A promotion can be switched on: a livery has its wrap, an ad a placement on with its picture.';
comment on function private.active_promos() is
  'The promotions shown now (active, inside their dates, nothing archived): public fields and media only, never the deal.';
comment on function public.active_promos() is
  'The promotions shown now (active, inside their dates, nothing archived): public fields and media only, never the deal.';
comment on function private.promos_before_write() is
  'Trigger: archiving switches off; switching on needs pictures; at most 5 exclusive liveries live at once (livery_cap).';
comment on function private.promos_before_delete() is
  'Trigger: a promotion that has been on is archived, never deleted (promo_was_live).';
comment on function private.promo_row_changes(jsonb, jsonb) is
  'The columns that changed between two rows, as from and to objects (timestamps left out).';
comment on function private.audit_advertiser_change() is
  'Trigger: writes an advertiser''s change to promo_audit_events; archiving one switches its promotions off.';
comment on function private.audit_promo_change() is
  'Trigger: writes a promotion''s change to promo_audit_events.';
comment on function private.audit_promo_placement() is
  'Trigger: writes a placement switched on or off to promo_audit_events.';
