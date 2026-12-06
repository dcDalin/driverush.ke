-- ===================================================
-- FUNCTION: record_acquisition
-- ===================================================
-- The signed-in learner's first tagged visit (owner, 2026-12-06), saved once:
-- the /welcome action reads the `dr_src` cookie and hands it here. A second
-- call changes nothing (first touch wins). Values are trimmed to their
-- limits; an empty source saves nothing.
--
-- Access:  authenticated (the learner)
-- Guard:   self (writes only auth.uid()'s own row)
-- Callers: /welcome action (server, learner session)
create or replace function private.record_acquisition(
  p_source text,
  p_medium text default null,
  p_campaign text default null,
  p_content text default null,
  p_click_id text default null,
  p_landing_path text default null,
  p_first_seen_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_path text := nullif(btrim(p_landing_path), '');
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if nullif(btrim(p_source), '') is null and p_click_id is null then
    return;
  end if;
  if v_path is not null and (v_path !~ '^/' or char_length(v_path) > 200) then
    v_path := null;
  end if;
  insert into public.learner_acquisition (user_id, utm_source, utm_medium, utm_campaign, utm_content,
                                          click_id, landing_path, first_seen_at)
  values (v_uid,
          left(nullif(lower(btrim(p_source)), ''), 80),
          left(nullif(lower(btrim(p_medium)), ''), 80),
          left(nullif(btrim(p_campaign), ''), 120),
          left(nullif(btrim(p_content), ''), 120),
          case when p_click_id in ('fbclid', 'ttclid', 'gclid') then p_click_id end,
          v_path,
          case when p_first_seen_at <= now() and p_first_seen_at > now() - interval '60 days'
               then p_first_seen_at end)
  on conflict (user_id) do nothing;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body writes only auth.uid()'s own row)
-- Callers: /welcome action (server, learner session)
create or replace function public.record_acquisition(
  p_source text,
  p_medium text default null,
  p_campaign text default null,
  p_content text default null,
  p_click_id text default null,
  p_landing_path text default null,
  p_first_seen_at timestamptz default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.record_acquisition(p_source, p_medium, p_campaign, p_content, p_click_id,
                                    p_landing_path, p_first_seen_at);
$$;

revoke all on function private.record_acquisition(text, text, text, text, text, text, timestamptz) from public;
revoke all on function public.record_acquisition(text, text, text, text, text, text, timestamptz) from public;
grant execute on function private.record_acquisition(text, text, text, text, text, text, timestamptz) to service_role;
grant execute on function public.record_acquisition(text, text, text, text, text, text, timestamptz) to service_role;

comment on function private.record_acquisition(text, text, text, text, text, text, timestamptz) is
  'Learner: saves how they first came (utm, ad click), once.';
comment on function public.record_acquisition(text, text, text, text, text, text, timestamptz) is
  'Learner: saves how they first came (utm, ad click), once.';
