/**
 * Reads for promotions. Everyone reads the ones shown now through
 * `active_promos()` (guests included); DriveRush staff read the tables
 * themselves (row level security: private.is_staff), a page at a time,
 * searched and filtered in the database. Reads throw.
 */
import type { AdvertiserFilters, PromoFilters } from "~/schemas/promos";
import { type ActivePromo, parseActivePromos } from "~/schemas/promos";

import { orThrow } from "../result";
import type { Enums, Tables, TypedSupabaseClient } from "../types";

export const PROMOS_PAGE_SIZE = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The promotions shown now, public fields and bucket-qualified media paths only. */
export async function getActivePromos(
  supabase: TypedSupabaseClient,
): Promise<ActivePromo[]> {
  return parseActivePromos(orThrow(await supabase.rpc("active_promos")));
}

export type PromoRow = Tables<"promos"> & {
  advertiser: Pick<
    Tables<"advertisers">,
    "id" | "name" | "kind" | "school_id" | "archived_at"
  > | null;
  placements: { slot: Enums<"promo_slot">; active: boolean }[];
};

const PROMO_COLUMNS =
  "*, advertiser:advertisers(id, name, kind, school_id, archived_at), placements:promo_placements(slot, active)";

/** Escapes a search for a PostgREST `ilike` inside `or(...)`. */
function likeTerm(search: string) {
  return `%${search.replace(/[%_\\,()*]/g, " ").trim()}%`;
}

/**
 * The list's filters on a query of promotions (the list and its count use
 * the same): a search, a kind, an advertiser and a status, never archived
 * unless asked.
 */
function filtered<
  Q extends {
    or: (filters: string) => Q;
    eq: (column: string, value: string | boolean) => Q;
    not: (column: string, op: string, value: null) => Q;
    is: (column: string, value: null) => Q;
    lte: (column: string, value: string) => Q;
  },
>(query: Q, filters: PromoFilters, at: string): Q {
  let q = query;
  if (filters.q) {
    const term = likeTerm(filters.q);
    q = q.or(`title.ilike.${term},slug.ilike.${term}`);
  }
  if (filters.kind !== "all") q = q.eq("kind", filters.kind);
  if (filters.advertiser) q = q.eq("advertiser_id", filters.advertiser);
  switch (filters.status) {
    case "archived":
      return q.not("archived_at", "is", null);
    case "live":
      return q
        .eq("active", true)
        .is("archived_at", null)
        .lte("starts_at", at)
        .or(`ends_at.is.null,ends_at.gt.${at}`);
    case "on":
      return q.eq("active", true).is("archived_at", null);
    case "off":
      return q.eq("active", false).is("archived_at", null);
    default:
      return q.is("archived_at", null);
  }
}

/** One page of promotions, with how many match in all. */
export async function listPromos(
  supabase: TypedSupabaseClient,
  filters: PromoFilters,
  now = new Date(),
) {
  const query = filtered(
    supabase
      .from("promos")
      .select(PROMO_COLUMNS, { count: "exact" })
      .order("kind")
      .order("active", { ascending: false })
      .order("created_at", { ascending: false })
      .range(
        (filters.page - 1) * PROMOS_PAGE_SIZE,
        filters.page * PROMOS_PAGE_SIZE - 1,
      ),
    filters,
    now.toISOString(),
  );
  const { data, count, error } = await query;
  if (error) throw error;
  const total = count ?? 0;
  return {
    promos: (data ?? []) as unknown as PromoRow[],
    total,
    pages: Math.max(1, Math.ceil(total / PROMOS_PAGE_SIZE)),
  };
}

/**
 * How many promotions match the filters: a count only, so the page can
 * hold that many rows while the list is read.
 */
export async function countPromos(
  supabase: TypedSupabaseClient,
  filters: PromoFilters,
  now = new Date(),
): Promise<number> {
  const { count, error } = await filtered(
    supabase.from("promos").select("id", { count: "exact", head: true }),
    filters,
    now.toISOString(),
  );
  if (error) throw error;
  return count ?? 0;
}

/** One promotion with its advertiser and places, or null. */
export async function getPromo(
  supabase: TypedSupabaseClient,
  promoId: string,
): Promise<PromoRow | null> {
  if (!UUID.test(promoId)) return null;
  const data = orThrow(
    await supabase
      .from("promos")
      .select(PROMO_COLUMNS)
      .eq("id", promoId)
      .maybeSingle(),
  );
  return data as unknown as PromoRow | null;
}

/** How many are shown now: exclusive liveries (against the cap) and ads. */
export async function countLivePromos(
  supabase: TypedSupabaseClient,
  now = new Date(),
) {
  const at = now.toISOString();
  const live = (kind: Enums<"promo_kind">) =>
    supabase
      .from("promos")
      .select("id", { count: "exact", head: true })
      .eq("kind", kind)
      .eq("active", true)
      .is("archived_at", null)
      .lte("starts_at", at)
      .or(`ends_at.is.null,ends_at.gt.${at}`);
  const [liveries, ads] = await Promise.all([live("livery"), live("ad")]);
  if (liveries.error) throw liveries.error;
  if (ads.error) throw ads.error;
  return { liveries: liveries.count ?? 0, ads: ads.count ?? 0 };
}

export type AdvertiserRow = Tables<"advertisers"> & {
  school: { name: string; slug: string } | null;
  promos: { count: number }[];
};

/** One page of advertisers, with how many match in all. */
export async function listAdvertisers(
  supabase: TypedSupabaseClient,
  filters: AdvertiserFilters,
) {
  let query = supabase
    .from("advertisers")
    .select("*, school:schools(name, slug), promos(count)", { count: "exact" })
    .order("name")
    .range(
      (filters.page - 1) * PROMOS_PAGE_SIZE,
      filters.page * PROMOS_PAGE_SIZE - 1,
    );
  if (filters.q) {
    const term = likeTerm(filters.q);
    query = query.or(`name.ilike.${term},contact_email.ilike.${term}`);
  }
  if (filters.show === "current") query = query.is("archived_at", null);
  if (filters.show === "archived") query = query.not("archived_at", "is", null);
  const { data, count, error } = await query;
  if (error) throw error;
  const total = count ?? 0;
  return {
    advertisers: (data ?? []) as unknown as AdvertiserRow[],
    total,
    pages: Math.max(1, Math.ceil(total / PROMOS_PAGE_SIZE)),
  };
}

/**
 * How many advertisers match the filters: a count only, so the page can
 * hold that many rows while the list is read.
 */
export async function countAdvertisers(
  supabase: TypedSupabaseClient,
  filters: AdvertiserFilters,
): Promise<number> {
  let query = supabase
    .from("advertisers")
    .select("id", { count: "exact", head: true });
  if (filters.q) {
    const term = likeTerm(filters.q);
    query = query.or(`name.ilike.${term},contact_email.ilike.${term}`);
  }
  if (filters.show === "current") query = query.is("archived_at", null);
  if (filters.show === "archived") query = query.not("archived_at", "is", null);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

/** One advertiser, or null. */
export async function getAdvertiser(
  supabase: TypedSupabaseClient,
  advertiserId: string,
) {
  if (!UUID.test(advertiserId)) return null;
  return orThrow(
    await supabase
      .from("advertisers")
      .select("*")
      .eq("id", advertiserId)
      .maybeSingle(),
  );
}

/** Every advertiser not archived, for the promotion form and the filter. */
export async function listAdvertiserOptions(supabase: TypedSupabaseClient) {
  return orThrow(
    await supabase
      .from("advertisers")
      .select("id, name, kind, school_id, archived_at")
      .order("name"),
  );
}

/** Every school, for a school advertiser's pick. */
export async function listSchoolOptions(supabase: TypedSupabaseClient) {
  return orThrow(
    await supabase.from("schools").select("id, name, slug").order("name"),
  );
}

/** A promotion's latest changes, newest first. */
export async function listPromoHistory(
  supabase: TypedSupabaseClient,
  promoId: string,
  limit = 20,
) {
  return orThrow(
    await supabase
      .from("promo_audit_events")
      .select("id, action, actor_id, from_values, to_values, occurred_at")
      .eq("promo_id", promoId)
      .order("occurred_at", { ascending: false })
      .limit(limit),
  );
}
