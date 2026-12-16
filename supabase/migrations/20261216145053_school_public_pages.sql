SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.board_schools()
  RETURNS jsonb
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select coalesce(jsonb_agg(
           private.board_school_json(s, l)
             || jsonb_build_object('page', private.school_has_public_page(s.id))
           order by s.name), '[]'::jsonb)
    from public.schools as s
    left join public.school_liveries as l on l.school_id = s.id and l.status = 'live'
   where private.is_active_school(s.id);
$function$;

CREATE OR REPLACE FUNCTION private.school_has_public_page (
  p_school_id uuid
)
  RETURNS boolean
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  return private.is_active_school(p_school_id)
     and private.school_takes_payments(p_school_id)
     and private.school_deal_accepted(p_school_id)
     and exists (
       select 1 from public.school_liveries as l
        where l.school_id = p_school_id and l.status = 'live'
     );
end;
$function$;

COMMENT ON FUNCTION "private"."board_schools"() IS 'Every active school with a profile or live livery, public fields only, and whether it has its own public page: the app''s school manifest.';

COMMENT ON FUNCTION "private"."school_has_public_page"(uuid) IS 'Whether the school is fully set up (public, taking payments, its deal accepted, a livery live), so it has its own public page.';

REVOKE ALL ON FUNCTION "private"."school_has_public_page"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."school_has_public_page"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_has_public_page"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_has_public_page"(uuid) TO "service_role";
