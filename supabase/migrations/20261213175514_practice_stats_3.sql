SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.valid_event_payload (
  p_kind public.learner_event_kind,
  p      jsonb
)
  RETURNS boolean
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
  AS $function$
declare
  v_fault jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' or pg_column_size(p) > 2048 then
    return false;
  end if;
  -- A theory lesson's go (owner, 2026-12-03): optional everywhere (older
  -- phones send none), a uuid when present.
  if p_kind in ('level_started', 'level_completed', 'block_answered') and p ? 'attempt'
     and (jsonb_typeof(p -> 'attempt') is distinct from 'string'
          or p ->> 'attempt' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    return false;
  end if;
  case p_kind
  when 'level_started', 'paywall_seen' then
    return true;
  when 'offer_shown' then
    -- A pass offer shown (owner, 2026-12-03): where, from the list in
    -- `OfferSurface` (app/lib/pass/offer.ts); `school` when a school's
    -- invite was offered first.
    return coalesce(p ->> 'surface', '') in ('board_wall', 'lesson_wall', 'signs_limit', 'level_done',
                                             'chapter_done', 'streak', 'invite')
       and (not p ? 'school' or jsonb_typeof(p -> 'school') = 'boolean');
  when 'level_completed' then
    if p ? 'right' and not private.json_num_in(p, 'right', 0, 100) then
      return false;
    end if;
    if p ? 'total' and not private.json_num_in(p, 'total', 1, 100) then
      return false;
    end if;
    -- A lesson's end screen: its score and stars.
    if (p ? 'score' and not private.json_num_in(p, 'score', 0, 100))
       or (p ? 'stars' and not private.json_num_in(p, 'stars', 0, 3)) then
      return false;
    end if;
    return coalesce(p ->> 'kind' in ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock', 'lesson', 'road_test'), true);
  when 'block_answered' then
    -- A block of a theory lesson: {block, hash, score, tries, revealed,
    -- seconds, skills: [{id, box}], attempt?} (`app/lib/lesson/theory-events.ts`).
    if coalesce(p ->> 'block', '') !~ '^[a-z0-9][a-z0-9-]{0,59}$'
       or not private.json_num_in(p, 'score', 0, 100)
       or not private.json_num_in(p, 'tries', 0, 50)
       or (p ? 'seconds' and not private.json_num_in(p, 'seconds', 0, 3600))
       or jsonb_typeof(p -> 'revealed') is distinct from 'boolean'
       or (p ? 'hash' and coalesce(p ->> 'hash', '') !~ '^[0-9a-f]{12}$') then
      return false;
    end if;
    if p ? 'skills' then
      if jsonb_typeof(p -> 'skills') <> 'array' or jsonb_array_length(p -> 'skills') > 10 then
        return false;
      end if;
      for v_fault in select * from jsonb_array_elements(p -> 'skills') loop
        if jsonb_typeof(v_fault) <> 'object'
           or coalesce(v_fault ->> 'id', '') !~ '^[a-z][a-z0-9-]{1,59}$'
           or not private.json_num_in(v_fault, 'box', 0, 5) then
          return false;
        end if;
      end loop;
    end if;
    return true;
  when 'task_attempt' then
    if coalesce(p ->> 'context', '') not in ('level', 'mock', 'drill', 'daily')
       or coalesce(p ->> 'outcome', '') not in ('passed', 'stopped', 'missed', 'abandoned') then
      return false;
    end if;
    if not private.json_num_in(p, 'stars', 0, 3) or not private.json_num_in(p, 'score', 0, 1000)
       or not private.json_num_in(p, 'ms', 0, 3600000) then
      return false;
    end if;
    if (p ? 'hinted' and jsonb_typeof(p -> 'hinted') <> 'boolean')
       or (p ? 'clean' and jsonb_typeof(p -> 'clean') <> 'boolean') then
      return false;
    end if;
    if p ? 'faults' then
      if jsonb_typeof(p -> 'faults') <> 'array' then
        return false;
      end if;
      if jsonb_array_length(p -> 'faults') > 30 then
        return false;
      end if;
      for v_fault in select * from jsonb_array_elements(p -> 'faults') loop
        if jsonb_typeof(v_fault) <> 'object'
           or coalesce(v_fault ->> 'rule', '') !~ '^[a-z_]{1,40}$'
           or coalesce(v_fault ->> 'sev', '') not in ('small', 'serious', 'route') then
          return false;
        end if;
      end loop;
    end if;
    return true;
  when 'mock_finished' then
    if not private.json_num_in(p, 'total', 1, 10) then
      return false;
    end if;
    if not private.json_num_in(p, 'clean', 0, (p ->> 'total')::numeric) then
      return false;
    end if;
    if p ? 'challenges' then
      if jsonb_typeof(p -> 'challenges') <> 'array' then
        return false;
      end if;
      return jsonb_array_length(p -> 'challenges') <= 10;
    end if;
    return true;
  when 'sign_graded' then
    return coalesce(p ->> 'trainer', '') in ('pelican', 'signs3d')
       and coalesce(p ->> 'result', '') in ('knew', 'missed')
       and private.json_num_in(p, 'box', 0, 5);
  when 'drill_graded' then
    -- A theory drill question graded (owner, 2026-12-13): {question,
    -- result, box} (`app/lib/theory-drill-store.ts`).
    return coalesce(p ->> 'question', '') ~ '^[a-z0-9][a-z0-9-]{0,59}$'
       and coalesce(p ->> 'result', '') in ('knew', 'missed')
       and private.json_num_in(p, 'box', 0, 5);
  when 'practice_time' then
    if coalesce(p ->> 'surface', '') not in ('board', 'pelican', 'signs3d', 'theory', 'drill')
       or not private.json_num_in(p, 'seconds', 1, 1800) then
      return false;
    end if;
    return (p ->> 'seconds')::numeric = trunc((p ->> 'seconds')::numeric);
  when 'progress_reset' then
    return coalesce(p ->> 'store', '') in ('board', 'pelican', 'signs3d');
  end case;
  return false;
end;
$function$;

CREATE OR REPLACE FUNCTION public.profile_by_username (
  p_username text
)
  RETURNS TABLE (
    username         text,
    is_private       boolean,
    visible          boolean,
    is_me            boolean,
    full_name        text,
    avatar_url       text,
    member_since     timestamp with time zone,
    points           integer,
    week_points      integer,
    rank             integer,
    week_rank        integer,
    school_name      text,
    practice_minutes integer,
    signs_graded     integer,
    drill_answered   integer
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.profile_by_username(p_username);
$function$;

REVOKE ALL ON FUNCTION "public"."profile_by_username"(text) FROM PUBLIC, "anon";

ALTER TABLE "public"."learner_points"
  ADD CONSTRAINT "learner_points_practice_points_check" CHECK ((practice_points >= 0));

ALTER TABLE "public"."learner_points_week"
  ADD CONSTRAINT "learner_points_week_practice_gain_check" CHECK ((practice_gain >= 0));

CREATE VIEW "private"."leaderboard_scores" AS  SELECT board,
    period,
    week_start,
    user_id,
    points,
    changed_at
   FROM ( SELECT 'board'::text AS board,
            'all'::text AS period,
            NULL::date AS week_start,
            p.user_id,
            p.board_points AS points,
            p.changed_at
           FROM public.learner_points p
          WHERE (p.board_points > 0)
        UNION ALL
         SELECT 'theory'::text AS text,
            'all'::text AS text,
            NULL::date AS date,
            p.user_id,
            p.theory_points,
            p.changed_at
           FROM public.learner_points p
          WHERE (p.theory_points > 0)
        UNION ALL
         SELECT 'all'::text AS text,
            'all'::text AS text,
            NULL::date AS date,
            p.user_id,
            p.total_points,
            p.changed_at
           FROM public.learner_points p
          WHERE (p.total_points > 0)
        UNION ALL
         SELECT 'practice'::text AS text,
            'all'::text AS text,
            NULL::date AS date,
            p.user_id,
            p.practice_points,
            p.changed_at
           FROM public.learner_points p
          WHERE (p.practice_points > 0)
        UNION ALL
         SELECT 'board'::text AS text,
            'week'::text AS text,
            w.week_start,
            w.user_id,
            w.board_gain,
            w.changed_at
           FROM public.learner_points_week w
          WHERE (w.board_gain > 0)
        UNION ALL
         SELECT 'theory'::text AS text,
            'week'::text AS text,
            w.week_start,
            w.user_id,
            w.theory_gain,
            w.changed_at
           FROM public.learner_points_week w
          WHERE (w.theory_gain > 0)
        UNION ALL
         SELECT 'all'::text AS text,
            'week'::text AS text,
            w.week_start,
            w.user_id,
            w.total_gain,
            w.changed_at
           FROM public.learner_points_week w
          WHERE (w.total_gain > 0)
        UNION ALL
         SELECT 'practice'::text AS text,
            'week'::text AS text,
            w.week_start,
            w.user_id,
            w.practice_gain,
            w.changed_at
           FROM public.learner_points_week w
          WHERE (w.practice_gain > 0)) s
  WHERE ((EXISTS ( SELECT 1
           FROM public.profiles pr
          WHERE ((pr.id = s.user_id) AND (pr.onboarded_at IS NOT NULL)))) AND (NOT (EXISTS ( SELECT 1
           FROM public.user_roles r
          WHERE ((r.user_id = s.user_id) AND (r.role = ANY (ARRAY['driverush_su'::public.app_role, 'driverush_admin'::public.app_role])))))));

CREATE INDEX learner_points_practice_idx ON public.learner_points USING btree (practice_points DESC)
  WHERE (practice_points > 0);

CREATE INDEX learner_points_week_practice_idx ON public.learner_points_week USING btree (week_start, practice_gain DESC);

COMMENT ON FUNCTION "private"."add_activity"(uuid, uuid, timestamp
  with time zone, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer) IS 'Adds to one track''s Nairobi day of practice, under the daily cap.';

COMMENT ON FUNCTION "private"."profile_by_username"(text) IS 'A learner''s profile page: in full when public or the caller may see them, else a lock and a masked username.';

COMMENT ON FUNCTION "private"."school_progress_rows"(uuid, uuid, timestamp with time zone, text, uuid) IS 'Every enrolled student of a school with their figures (no guard; callers check).';

COMMENT ON FUNCTION "public"."profile_by_username"(text) IS 'A learner''s profile page: in full when public or the caller may see them, else a lock and a masked username.';

COMMENT ON TYPE "public"."learner_event_kind" IS 'A learner event: level started or completed, task attempt, mock finished, sign graded, theory block answered, practice time, paywall seen, offer shown, progress reset, theory drill question graded.';

COMMENT ON VIEW "private"."leaderboard_scores" IS 'Everyone listed on every leaderboard (board, theory, both, practice minutes; all time or a week), read off the points indexes.';

REVOKE ALL
  ON FUNCTION "private"."add_activity"(uuid, uuid, timestamp WITH time zone, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer)
  FROM PUBLIC;

REVOKE ALL
  ON FUNCTION "private"."add_activity"(uuid, uuid, timestamp WITH time zone, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer)
  FROM "postgres";

GRANT EXECUTE
  ON FUNCTION "private"."add_activity"(uuid, uuid, timestamp WITH time zone, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer)
  TO "postgres";

GRANT EXECUTE
  ON FUNCTION "private"."add_activity"(uuid, uuid, timestamp WITH time zone, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer)
  TO "service_role";

REVOKE ALL ON FUNCTION "private"."profile_by_username"(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."profile_by_username"(text) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."profile_by_username"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."profile_by_username"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."profile_by_username"(text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_progress_rows"(uuid, uuid, timestamp WITH time zone, text, uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."school_progress_rows"(uuid, uuid, timestamp WITH time zone, text, uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_progress_rows"(uuid, uuid, timestamp WITH time zone, text, uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_progress_rows"(uuid, uuid, timestamp WITH time zone, text, uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."profile_by_username"(text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."profile_by_username"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."profile_by_username"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."profile_by_username"(text) TO "service_role";

GRANT SELECT ON TABLE "private"."leaderboard_scores" TO "service_role";


-- Data: every own track with sign practice gets its summary refreshed once,
-- which also fills the practice board's minutes (refresh_learner_points).
-- Drill practice starts counting with the phones that send it.
SELECT private.refresh_track_summary(t.id)
  FROM public.learner_tracks AS t
 WHERE t.school_id IS NULL
   AND EXISTS (SELECT 1 FROM public.learner_daily_activity AS d
                WHERE d.track_id = t.id AND (d.sign_seconds > 0 OR d.signs_graded > 0));
