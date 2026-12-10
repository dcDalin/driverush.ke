-- ===================================================
-- FUNCTIONS: the su's spend, categories and targets (owner, 2026-12-10)
-- ===================================================
-- The console's Unit economics page: the su types in what DriveRush spends
-- (any cadence, any category) and sets the targets each customer category
-- is held to. su only (private.is_su), never plain staff; every change is a
-- row in platform_audit_events.

-- Spend counted in a window of Nairobi days, both ends included: each live
-- entry's amount times the share of its days inside the window, with its
-- category.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ue_window, su_unit_economics_breakdown, su_cost_entries
create or replace function private.ue_spend(p_from date, p_to date)
returns table (
  entry_id uuid,
  category_id uuid,
  kind text,
  segment text,
  channel text,
  utm_campaign text,
  amount_kes numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, c.id, c.kind, c.segment, c.channel, e.utm_campaign,
         e.amount_kes::numeric
           * (least(e.ends_on, p_to) - greatest(e.starts_on, p_from) + 1)
           / (e.ends_on - e.starts_on + 1)
    from public.cost_entries as e
    join public.cost_categories as c on c.id = e.category_id
   where e.deleted_at is null
     and e.starts_on <= p_to and e.ends_on >= p_from;
$$;

-- Every spend category, archived ones last, for the page's forms and lists.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_cost_categories()
returns table (
  id uuid,
  name text,
  kind text,
  segment text,
  channel text,
  archived_at timestamptz,
  entries integer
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
  select c.id, c.name, c.kind, c.segment, c.channel, c.archived_at,
         (select count(*)::integer from public.cost_entries as e
           where e.category_id = c.id and e.deleted_at is null)
    from public.cost_categories as c
   order by c.archived_at is not null, c.kind, c.segment, lower(c.name);
end;
$$;

-- The spend entries that touch a window, newest first: the whole amount and
-- the part counted in the window.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_cost_entries(p_from date, p_to date)
returns table (
  id uuid,
  category_id uuid,
  category text,
  kind text,
  segment text,
  starts_on date,
  ends_on date,
  amount_kes integer,
  in_window_kes numeric,
  utm_campaign text,
  note text,
  updated_at timestamptz,
  updated_by_name text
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
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  return query
  select e.id, c.id, c.name, c.kind, c.segment, e.starts_on, e.ends_on, e.amount_kes,
         round(s.amount_kes, 2), e.utm_campaign, e.note, e.updated_at,
         coalesce(p.full_name, p.username)
    from private.ue_spend(p_from, p_to) as s
    join public.cost_entries as e on e.id = s.entry_id
    join public.cost_categories as c on c.id = e.category_id
    left join public.profiles as p on p.id = coalesce(e.updated_by, e.created_by)
   order by e.starts_on desc, e.created_at desc
   limit 500;
end;
$$;

-- The targets, learners' then schools'.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_economics_targets()
returns table (
  segment text,
  metric text,
  direction text,
  target numeric,
  floor numeric,
  low numeric,
  updated_at timestamptz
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
  select t.segment, t.metric, t.direction, t.target, t.floor, t.low, t.updated_at
    from public.economics_targets as t
   order by t.segment, t.metric;
end;
$$;

-- Adds a spend category (p_id null) or changes one. A channel only on an
-- acquisition category for learners or shared.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_save_cost_category(
  p_id uuid,
  p_name text,
  p_kind text,
  p_segment text,
  p_channel text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_old public.cost_categories;
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 60 then
    raise exception 'bad_name' using errcode = 'P0001';
  end if;
  if p_kind is null or p_kind not in ('acquisition', 'running')
     or p_segment is null or p_segment not in ('learners', 'schools', 'shared') then
    raise exception 'bad_category' using errcode = 'P0001';
  end if;
  if p_channel is not null and (p_kind <> 'acquisition' or p_segment = 'schools') then
    raise exception 'channel_not_allowed' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cost_categories as c
              where lower(btrim(c.name)) = lower(v_name) and c.id is distinct from p_id) then
    raise exception 'name_taken' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.cost_categories (name, kind, segment, channel, created_by)
    values (v_name, p_kind, p_segment, p_channel, auth.uid())
    returning id into v_id;
    perform private.platform_audit('cost_category_added', jsonb_build_object(
      'category', v_id, 'name', v_name, 'kind', p_kind, 'segment', p_segment, 'channel', p_channel));
    return v_id;
  end if;

  select * into v_old from public.cost_categories as c where c.id = p_id for update;
  if v_old.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.cost_categories
     set name = v_name, kind = p_kind, segment = p_segment, channel = p_channel, updated_at = now()
   where id = p_id;
  perform private.platform_audit('cost_category_changed', jsonb_build_object(
    'category', p_id, 'from', jsonb_build_object('name', v_old.name, 'kind', v_old.kind,
                                                 'segment', v_old.segment, 'channel', v_old.channel),
    'to', jsonb_build_object('name', v_name, 'kind', p_kind, 'segment', p_segment, 'channel', p_channel)));
  return p_id;
end;
$$;

-- Archives a spend category (no new entries; its entries still count) or
-- brings it back.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_archive_cost_category(p_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.cost_categories;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_old from public.cost_categories as c where c.id = p_id for update;
  if v_old.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_archived, true) = (v_old.archived_at is not null) then
    return;
  end if;
  update public.cost_categories
     set archived_at = case when coalesce(p_archived, true) then now() end, updated_at = now()
   where id = p_id;
  perform private.platform_audit(
    case when coalesce(p_archived, true) then 'cost_category_archived' else 'cost_category_restored' end,
    jsonb_build_object('category', p_id, 'name', v_old.name));
end;
$$;

-- Adds a spend entry (p_id null) or changes one: an amount over a range of
-- days (a day, a week, a month, any range up to a year). A new entry needs a
-- category that is not archived.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_save_cost_entry(
  p_id uuid,
  p_category_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_amount_kes integer,
  p_utm_campaign text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category public.cost_categories;
  v_old public.cost_entries;
  v_campaign text := nullif(btrim(coalesce(p_utm_campaign, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_category from public.cost_categories as c where c.id = p_category_id;
  if v_category.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on
     or p_ends_on - p_starts_on > 366 then
    raise exception 'bad_range' using errcode = 'P0001';
  end if;
  if p_amount_kes is null or p_amount_kes not between 1 and 100000000 then
    raise exception 'bad_amount' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_campaign, '')) > 120 or char_length(coalesce(v_note, '')) > 280 then
    raise exception 'too_long' using errcode = 'P0001';
  end if;

  if p_id is null then
    if v_category.archived_at is not null then
      raise exception 'category_archived' using errcode = 'P0001';
    end if;
    insert into public.cost_entries (category_id, starts_on, ends_on, amount_kes, utm_campaign, note,
                                     created_by, updated_by)
    values (p_category_id, p_starts_on, p_ends_on, p_amount_kes, v_campaign, v_note, auth.uid(), auth.uid())
    returning id into v_id;
    perform private.platform_audit('cost_entry_added', jsonb_build_object(
      'entry', v_id, 'category', v_category.name, 'from', p_starts_on, 'to', p_ends_on,
      'amount_kes', p_amount_kes));
    return v_id;
  end if;

  select * into v_old from public.cost_entries as e where e.id = p_id and e.deleted_at is null for update;
  if v_old.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.cost_entries
     set category_id = p_category_id, starts_on = p_starts_on, ends_on = p_ends_on,
         amount_kes = p_amount_kes, utm_campaign = v_campaign, note = v_note,
         updated_by = auth.uid(), updated_at = now()
   where id = p_id;
  perform private.platform_audit('cost_entry_changed', jsonb_build_object(
    'entry', p_id, 'category', v_category.name,
    'from', jsonb_build_object('starts_on', v_old.starts_on, 'ends_on', v_old.ends_on, 'amount_kes', v_old.amount_kes),
    'to', jsonb_build_object('starts_on', p_starts_on, 'ends_on', p_ends_on, 'amount_kes', p_amount_kes)));
  return p_id;
end;
$$;

-- Removes a spend entry (kept, marked removed; it no longer counts).
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_delete_cost_entry(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.cost_entries;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.cost_entries as e
     set deleted_at = now(), updated_by = auth.uid(), updated_at = now()
   where e.id = p_id and e.deleted_at is null
  returning * into v_old;
  if v_old.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.platform_audit('cost_entry_removed', jsonb_build_object(
    'entry', p_id, 'from', v_old.starts_on, 'to', v_old.ends_on, 'amount_kes', v_old.amount_kes));
end;
$$;

-- Sets one target's numbers (the row stays; its direction never changes).
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_save_economics_target(
  p_segment text,
  p_metric text,
  p_target numeric,
  p_floor numeric,
  p_low numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.economics_targets;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_old from public.economics_targets as t
   where t.segment = p_segment and t.metric = p_metric for update;
  if v_old.metric is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_target is null or p_floor is null or p_target < 0 or p_floor < 0
     or p_target > 100000 or p_floor > 100000
     or (v_old.direction = 'higher' and p_floor > p_target)
     or (v_old.direction = 'lower' and p_floor < p_target)
     or (p_low is not null and (p_low < 0 or p_low > p_target)) then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  update public.economics_targets
     set target = p_target, floor = p_floor, low = p_low, updated_by = auth.uid(), updated_at = now()
   where segment = p_segment and metric = p_metric;
  perform private.platform_audit('economics_target_set', jsonb_build_object(
    'segment', p_segment, 'metric', p_metric,
    'from', jsonb_build_object('target', v_old.target, 'floor', v_old.floor, 'low', v_old.low),
    'to', jsonb_build_object('target', p_target, 'floor', p_floor, 'low', p_low)));
end;
$$;

-- ── Data API wrappers (security invoker; the private body guards) ────────

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_cost_categories()
returns table (id uuid, name text, kind text, segment text, channel text, archived_at timestamptz, entries integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.su_cost_categories();
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_cost_entries(p_from date, p_to date)
returns table (
  id uuid,
  category_id uuid,
  category text,
  kind text,
  segment text,
  starts_on date,
  ends_on date,
  amount_kes integer,
  in_window_kes numeric,
  utm_campaign text,
  note text,
  updated_at timestamptz,
  updated_by_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.su_cost_entries(p_from, p_to);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_economics_targets()
returns table (segment text, metric text, direction text, target numeric, floor numeric, low numeric, updated_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.su_economics_targets();
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_save_cost_category(
  p_id uuid,
  p_name text,
  p_kind text,
  p_segment text,
  p_channel text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.su_save_cost_category(p_id, p_name, p_kind, p_segment, p_channel);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_archive_cost_category(p_id uuid, p_archived boolean)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.su_archive_cost_category(p_id, p_archived);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_save_cost_entry(
  p_id uuid,
  p_category_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_amount_kes integer,
  p_utm_campaign text default null,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.su_save_cost_entry(p_id, p_category_id, p_starts_on, p_ends_on, p_amount_kes, p_utm_campaign, p_note);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_delete_cost_entry(p_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.su_delete_cost_entry(p_id);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_save_economics_target(
  p_segment text,
  p_metric text,
  p_target numeric,
  p_floor numeric,
  p_low numeric default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.su_save_economics_target(p_segment, p_metric, p_target, p_floor, p_low);
$$;

revoke all on function private.ue_spend(date, date) from public;
revoke all on function private.su_cost_categories() from public;
revoke all on function private.su_cost_entries(date, date) from public;
revoke all on function private.su_economics_targets() from public;
revoke all on function private.su_save_cost_category(uuid, text, text, text, text) from public;
revoke all on function private.su_archive_cost_category(uuid, boolean) from public;
revoke all on function private.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) from public;
revoke all on function private.su_delete_cost_entry(uuid) from public;
revoke all on function private.su_save_economics_target(text, text, numeric, numeric, numeric) from public;
revoke all on function public.su_cost_categories() from public;
revoke all on function public.su_cost_entries(date, date) from public;
revoke all on function public.su_economics_targets() from public;
revoke all on function public.su_save_cost_category(uuid, text, text, text, text) from public;
revoke all on function public.su_archive_cost_category(uuid, boolean) from public;
revoke all on function public.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) from public;
revoke all on function public.su_delete_cost_entry(uuid) from public;
revoke all on function public.su_save_economics_target(text, text, numeric, numeric, numeric) from public;
grant execute on function private.ue_spend(date, date) to service_role;

comment on function private.ue_spend(date, date) is
  'Spend counted in a window of Nairobi days: each live entry pro rata by day, with its category.';
comment on function private.su_cost_categories() is
  'su: every spend category and how many entries it holds (guarded).';
comment on function private.su_cost_entries(date, date) is
  'su: the spend entries touching a window, with the part counted in it (guarded).';
comment on function private.su_economics_targets() is
  'su: the unit economics targets per customer category (guarded).';
comment on function private.su_save_cost_category(uuid, text, text, text, text) is
  'su: adds or changes a spend category; audited (guarded).';
comment on function private.su_archive_cost_category(uuid, boolean) is
  'su: archives or restores a spend category; audited (guarded).';
comment on function private.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) is
  'su: adds or changes a spend entry over a range of days; audited (guarded).';
comment on function private.su_delete_cost_entry(uuid) is
  'su: removes a spend entry (kept, no longer counted); audited (guarded).';
comment on function private.su_save_economics_target(text, text, numeric, numeric, numeric) is
  'su: sets a unit economics target''s numbers; audited (guarded).';
comment on function public.su_cost_categories() is 'su: the spend categories.';
comment on function public.su_cost_entries(date, date) is 'su: the spend entries touching a window.';
comment on function public.su_economics_targets() is 'su: the unit economics targets.';
comment on function public.su_save_cost_category(uuid, text, text, text, text) is 'su: adds or changes a spend category.';
comment on function public.su_archive_cost_category(uuid, boolean) is 'su: archives or restores a spend category.';
comment on function public.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) is 'su: adds or changes a spend entry.';
comment on function public.su_delete_cost_entry(uuid) is 'su: removes a spend entry.';
comment on function public.su_save_economics_target(text, text, numeric, numeric, numeric) is 'su: sets a unit economics target.';
