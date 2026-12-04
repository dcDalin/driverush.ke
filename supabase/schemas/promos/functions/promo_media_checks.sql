-- ===================================================
-- FUNCTIONS: CHECKs for promotion media
-- ===================================================
-- Files in the promo-media bucket are named by content, like school-media:
--   <promo_id>/<kind>/<sha256, 16 hex>.<webp|png|jpg>
-- (kind: wrap, wrap_<vehicle>, top_board, billboard, shop_board, logo,
-- banner) so a path never changes meaning, is cached for a year, and only
-- ever points into its own promotion's folder. promos.media holds them:
--   { "wrap":       { "hi": path, "lo": path },            the saloon's wrap
--     "wrap_<vehicle>": { "hi": path, "lo": path },        another vehicle's
--       (hatchback, wagon, crossover, suv, pickup, van, lorry; optional,
--       the saloon's is the one a livery needs; owner 2026-12-04, Faras)
--     "top_board":  { path, width, height, metres: { width, height }, cut, edge },
--     "billboard":  { path, width, height },  "shop_board": { ... },
--     "logo":       { path, width, height },  "banner":     { ... } }
-- Listed before the promos tables: their CHECKs call these.

-- Access:  authenticated (a CHECK runs as the writer: staff write promos)
-- Guard:   public (a pure check of its arguments; reads no table)
-- Callers: CHECK on promos (through private.valid_promo_media)
create or replace function private.valid_promo_path(p_path text, p_promo_id uuid, p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
     and p_path ~ '^[0-9a-f-]{36}/(wrap|wrap_(hatchback|wagon|crossover|suv|pickup|van|lorry)|top_board|billboard|shop_board|logo|banner)/[0-9a-f]{16}\.(webp|png|jpg)$'
     and split_part(p_path, '/', 1) = p_promo_id::text
     and split_part(p_path, '/', 2) = p_kind;
$$;

-- Access:  authenticated (a CHECK runs as the writer: staff write promos)
-- Guard:   public (a pure check of its arguments; reads no table)
-- Callers: CHECK on promos (through private.valid_promo_media)
create or replace function private.valid_promo_ref(p_ref jsonb, p_promo_id uuid, p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_ref) = 'object'
     and private.valid_promo_path(p_ref ->> 'path', p_promo_id, p_kind)
     and jsonb_typeof(p_ref -> 'width') = 'number'
     and jsonb_typeof(p_ref -> 'height') = 'number'
     and (p_ref ->> 'width')::numeric between 1 and 8192
     and (p_ref ->> 'height')::numeric between 1 and 8192;
$$;

-- Every key a known slot, every value pointing into this promotion's folder.
--
-- Access:  authenticated (a CHECK runs as the writer: staff write promos)
-- Guard:   public (a pure check of its arguments; reads no table)
-- Callers: CHECK on promos
create or replace function private.valid_promo_media(p_media jsonb, p_promo_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_media) = 'object'
     and not exists (
       select 1 from jsonb_object_keys(p_media) as k
        where k not in ('wrap', 'wrap_hatchback', 'wrap_wagon', 'wrap_crossover',
                        'wrap_suv', 'wrap_pickup', 'wrap_van', 'wrap_lorry',
                        'top_board', 'billboard', 'shop_board', 'logo', 'banner')
     )
     -- Every wrap (the saloon's and each other vehicle's): hi and lo, both
     -- in this promotion's folder for that kind.
     and not exists (
       select 1 from jsonb_object_keys(p_media) as k
        where k like 'wrap%'
          and not (
            jsonb_typeof(p_media -> k) = 'object'
            and private.valid_promo_path(p_media -> k ->> 'hi', p_promo_id, k)
            and private.valid_promo_path(p_media -> k ->> 'lo', p_promo_id, k)
          )
     )
     and (not p_media ? 'top_board' or (
       private.valid_promo_ref(p_media -> 'top_board', p_promo_id, 'top_board')
       and jsonb_typeof(p_media #> '{top_board,metres}') = 'object'
       and coalesce((p_media #>> '{top_board,metres,width}')::numeric between 0.2 and 3, false)
       and coalesce((p_media #>> '{top_board,metres,height}')::numeric between 0.1 and 1.5, false)
       and coalesce((p_media #>> '{top_board,cut}')::numeric between 0 and 0.5, false)
       and coalesce(private.valid_hex_colour(p_media #>> '{top_board,edge}'), false)
     ))
     and (not p_media ? 'billboard' or private.valid_promo_ref(p_media -> 'billboard', p_promo_id, 'billboard'))
     and (not p_media ? 'shop_board' or private.valid_promo_ref(p_media -> 'shop_board', p_promo_id, 'shop_board'))
     and (not p_media ? 'logo' or private.valid_promo_ref(p_media -> 'logo', p_promo_id, 'logo'))
     and (not p_media ? 'banner' or private.valid_promo_ref(p_media -> 'banner', p_promo_id, 'banner'));
$$;

-- A file in some promotion's folder: what staff may write to promo-media.
--
-- Access:  authenticated (evaluated as the caller inside storage policies)
-- Guard:   public (a pure check of its argument; reads no table)
-- Callers: storage policies on promo-media (staff upload, replace, delete)
create or replace function private.is_promo_path(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null
     and p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(wrap|wrap_(hatchback|wagon|crossover|suv|pickup|van|lorry)|top_board|billboard|shop_board|logo|banner)/[0-9a-f]{16}\.(webp|png|jpg)$';
$$;

revoke all on function private.valid_promo_path(text, uuid, text) from public;
revoke all on function private.valid_promo_ref(jsonb, uuid, text) from public;
revoke all on function private.valid_promo_media(jsonb, uuid) from public;
revoke all on function private.is_promo_path(text) from public;
grant execute on function private.valid_promo_path(text, uuid, text) to service_role;
grant execute on function private.valid_promo_ref(jsonb, uuid, text) to service_role;
grant execute on function private.valid_promo_media(jsonb, uuid) to service_role;
grant execute on function private.is_promo_path(text) to service_role;

comment on function private.valid_promo_path(text, uuid, text) is
  'CHECK: a promo-media path <promo_id>/<kind>/<16 hex>.<webp|png|jpg> in this promotion''s folder.';
comment on function private.valid_promo_ref(jsonb, uuid, text) is
  'CHECK: { path, width, height } pointing at this promotion''s media of one kind.';
comment on function private.valid_promo_media(jsonb, uuid) is
  'CHECK: a promotion''s media by slot (wrap, wrap_<vehicle>, top_board, billboard, shop_board, logo, banner), all in its own folder.';
comment on function private.is_promo_path(text) is
  'Storage policy: a promotion file <promo_id>/<kind>/<16 hex>.<webp|png|jpg>.';
