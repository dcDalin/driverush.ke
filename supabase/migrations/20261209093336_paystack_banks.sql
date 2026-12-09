-- Paystack's Kenyan banks are kept in the database (owner, 2026-12-09:
-- Supabase does the work, Vercel presents; the Paystack key lives only in
-- Supabase): public.paystack_banks, read by the bank forms, replaced by the
-- payments function's daily job (private.replace_paystack_banks). Made by
-- `supabase db schema declarative sync` from supabase/schemas.

SET local check_function_bodies = off;

CREATE TABLE "public"."paystack_banks" (
  "code"       text                     NOT NULL,
  "name"       text                     NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "paystack_banks_code_check" CHECK (((char_length(code) >= 1) AND (char_length(code) <= 20))),
  CONSTRAINT "paystack_banks_name_check" CHECK (((char_length(name) >= 1) AND (char_length(name) <= 200))),
  CONSTRAINT "paystack_banks_pkey" PRIMARY KEY (code)
);

ALTER TABLE "public"."paystack_banks"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."paystack_banks" FROM "anon";

CREATE OR REPLACE FUNCTION private.replace_paystack_banks (
  p_banks jsonb
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_rows integer;
begin
  if jsonb_typeof(p_banks) is distinct from 'array' then
    return (select count(*)::integer from public.paystack_banks);
  end if;
  select count(distinct btrim(b ->> 'code'))::integer into v_rows
    from jsonb_array_elements(p_banks) as b
   where coalesce(btrim(b ->> 'code'), '') <> '' and coalesce(btrim(b ->> 'name'), '') <> '';
  if v_rows = 0 then
    return (select count(*)::integer from public.paystack_banks);
  end if;
  delete from public.paystack_banks as pb
   where not exists (select 1 from jsonb_array_elements(p_banks) as b
                      where btrim(b ->> 'code') = pb.code and coalesce(btrim(b ->> 'name'), '') <> '');
  insert into public.paystack_banks (code, name, updated_at)
    select distinct on (btrim(b ->> 'code')) btrim(b ->> 'code'), btrim(b ->> 'name'), now()
      from jsonb_array_elements(p_banks) as b
     where coalesce(btrim(b ->> 'code'), '') <> '' and coalesce(btrim(b ->> 'name'), '') <> ''
  on conflict (code) do update set name = excluded.name, updated_at = excluded.updated_at;
  return v_rows;
end;
$function$;

CREATE OR REPLACE FUNCTION public.replace_paystack_banks (
  p_banks jsonb
)
  RETURNS integer
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.replace_paystack_banks(p_banks);
$function$;

REVOKE ALL ON FUNCTION "public"."replace_paystack_banks"(jsonb) FROM PUBLIC, "anon", "authenticated";

CREATE POLICY "paystack_banks: signed in read" ON "public"."paystack_banks"
  FOR SELECT
  TO "authenticated"
  USING (true);

COMMENT ON FUNCTION "private"."replace_paystack_banks"(jsonb) IS 'Replaces Paystack''s Kenyan banks with today''s list (an empty list changes nothing).';

COMMENT ON FUNCTION "public"."replace_paystack_banks"(jsonb) IS 'The Edge Function''s way in to replace_paystack_banks (service role only).';

COMMENT ON TABLE "public"."paystack_banks" IS 'Paystack''s Kenyan banks for the bank forms, refreshed daily by the payments function.';

REVOKE ALL ON FUNCTION "private"."replace_paystack_banks"(jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."replace_paystack_banks"(jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."replace_paystack_banks"(jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."replace_paystack_banks"(jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "public"."replace_paystack_banks"(jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."replace_paystack_banks"(jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."replace_paystack_banks"(jsonb) TO "service_role";

REVOKE ALL ON TABLE "public"."paystack_banks" FROM "authenticated";

GRANT SELECT ON TABLE "public"."paystack_banks" TO "authenticated";

REVOKE ALL ON TABLE "public"."paystack_banks" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_banks" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_banks" TO "service_role";
