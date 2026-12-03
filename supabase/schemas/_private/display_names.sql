-- ===================================================
-- FUNCTIONS: the name a learner shows on the leaderboards (owner, 2026-12-03)
-- ===================================================
-- A leaderboard shows a first name and the surname's initial ("Mark K."),
-- never a full name or an email. A learner may write their own name instead
-- (profiles.display_name), within the rule below. Both are mirrored in
-- app/lib/leaderboard/display-name.ts (`shortName`, `validDisplayName`):
-- change one, change both (the unit and pgTAP tests use the same examples).
-- Listed with the private helpers because profiles' CHECK calls the rule.

-- Whether a leaderboard name is allowed: 2 to 40 characters, already
-- trimmed with single spaces, at least one letter, and nothing that reaches
-- a person: no email, no link, no phone number (7 digits or more).
--
-- Access:  authenticated (the CHECK on profiles runs as the writer)
-- Guard:   public (a pure check of its argument; reads no table)
-- Callers: CHECK on profiles.display_name, private.set_my_leaderboard_settings,
--          private.short_name
create or replace function private.valid_display_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null
     and char_length(p_name) between 2 and 40
     and p_name = btrim(p_name)
     and p_name !~ '\s\s'
     and p_name !~ '[[:cntrl:]]'
     and p_name ~ '[[:alpha:]]'
     and p_name !~ '@'
     and p_name !~* '(://|https?:|www\.)'
     and p_name !~* '[[:alnum:]-]\.(com|net|org|ke|co|io|app|me|info|biz|xyz|link|site|online|tv|ly|gg|africa|dev|shop|store)\M'
     and char_length(regexp_replace(p_name, '[^0-9]', '', 'g')) < 7;
$$;

-- A full name as the leaderboards show it: the first word and the last
-- word's initial ("Mark Kamau" is "Mark K."), the first word alone when
-- there is one, null when there is none or it would break the rule above.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.leaderboard_entries, private.my_leaderboard_settings
create or replace function private.short_name(p_full_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  with words as (
    select regexp_split_to_array(btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g')), ' ') as w
  ),
  shown as (
    select case
             when w[1] is null or w[1] = '' then null
             when cardinality(w) = 1 then left(w[1], 30)
             else left(w[1], 30) || ' ' || upper(left(w[cardinality(w)], 1)) || '.'
           end as name
      from words
  )
  select case when private.valid_display_name(name) then name end from shown;
$$;

revoke all on function private.valid_display_name(text) from public;
revoke all on function private.short_name(text) from public;
grant execute on function private.valid_display_name(text) to service_role;
grant execute on function private.short_name(text) to service_role;

comment on function private.valid_display_name(text) is
  'Whether a leaderboard name is allowed: 2 to 40 characters, trimmed, a letter, no email, link or phone number.';
comment on function private.short_name(text) is
  'A full name as the leaderboards show it: first name and the surname''s initial ("Mark K.").';
