/**
 * Changes to promotions, by DriveRush staff with their own session: row
 * level security lets staff write advertisers, promos and placements, and
 * the database's triggers hold the rest (the 5-livery cap, the pictures a
 * promotion needs to go live, never deleting one that has been on, the
 * audit). Writes return a `Result` whose error is a sentence for a toast.
 */
import { dayStart, endsAtFor } from "~/lib/promos/dates";
import type {
  PromoMediaKind,
  PromoSlot,
  SaveAdvertiserSchemaTypes,
  SavePromoSchemaTypes,
} from "~/schemas/promos";
import { PROMO_SLOTS } from "~/schemas/promos";

import { fail, ok, reasonFor, type Result, toResult } from "../result";
import type { Json, TypedSupabaseClient } from "../types";

/** A new advertiser (returns its id), or an edit. Its kind and school stay. */
export async function saveAdvertiser(
  supabase: TypedSupabaseClient,
  v: SaveAdvertiserSchemaTypes,
): Promise<Result<string | null>> {
  const fields = {
    name: v.name,
    contact_name: v.contactName || null,
    contact_email: v.contactEmail || null,
    notes: v.notes || null,
  };
  if (v.advertiserId) {
    const { data, error } = await supabase
      .from("advertisers")
      .update(fields)
      .eq("id", v.advertiserId)
      .select("id")
      .maybeSingle();
    if (error) return fail(reasonFor(error));
    return data ? ok(data.id) : fail("We could not find that.");
  }
  const { data, error } = await supabase
    .from("advertisers")
    .insert({
      ...fields,
      kind: v.kind,
      school_id: v.kind === "school" ? v.schoolId : null,
    })
    .select("id")
    .single();
  if (error) {
    return error.code === "23505"
      ? fail("That school is an advertiser already.")
      : fail(reasonFor(error));
  }
  return ok(data.id);
}

export async function setAdvertiserArchived(
  supabase: TypedSupabaseClient,
  advertiserId: string,
  archived: boolean,
) {
  return toResult(
    await supabase
      .from("advertisers")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", advertiserId),
  );
}

/**
 * A new promotion (made switched off; returns its id), or an edit. An ad's
 * places are set to the slots ticked (the rest switched off).
 */
export async function savePromo(
  supabase: TypedSupabaseClient,
  v: SavePromoSchemaTypes,
): Promise<Result<string>> {
  const fields = {
    slug: v.slug,
    title: v.title,
    paint: v.paint,
    ink: v.ink,
    starts_at: dayStart(v.startsOn),
    ends_at: endsAtFor(v.endsOn),
    weight: v.weight,
    paid_until: v.paidUntil || null,
    amount_kes: v.amountKes === "" ? null : v.amountKes,
    use_school_livery: v.kind === "livery" && v.useSchoolLivery,
  };
  let promoId: string;
  if (v.promoId) {
    const { data, error } = await supabase
      .from("promos")
      .update(fields)
      .eq("id", v.promoId)
      .select("id")
      .maybeSingle();
    if (error) return failSave(error);
    if (!data) return fail("We could not find that.");
    promoId = data.id;
  } else {
    const { data, error } = await supabase
      .from("promos")
      .insert({ ...fields, kind: v.kind, advertiser_id: v.advertiserId })
      .select("id")
      .single();
    if (error) return failSave(error);
    promoId = data.id;
  }
  if (v.kind === "ad") {
    const placed = await setPlacements(supabase, promoId, v.placements);
    if (placed.error) return fail(placed.error);
  }
  return ok(promoId);
}

function failSave(error: { code?: string; message: string }) {
  return fail<string>(
    error.code === "23505"
      ? "Another promotion has that short name."
      : reasonFor(error),
  );
}

/** Switches the ticked places on and every other one off. */
export async function setPlacements(
  supabase: TypedSupabaseClient,
  promoId: string,
  slots: PromoSlot[],
) {
  return toResult(
    await supabase.from("promo_placements").upsert(
      PROMO_SLOTS.map((slot) => ({
        promo_id: promoId,
        slot,
        active: slots.includes(slot),
      })),
    ),
  );
}

/** The one-tap switch. The database refuses a sixth live livery (`livery_cap`). */
export async function setPromoActive(
  supabase: TypedSupabaseClient,
  promoId: string,
  active: boolean,
) {
  return toResult(
    await supabase.from("promos").update({ active }).eq("id", promoId),
  );
}

/** Archiving switches it off; restoring leaves it off. */
export async function setPromoArchived(
  supabase: TypedSupabaseClient,
  promoId: string,
  archived: boolean,
) {
  return toResult(
    await supabase
      .from("promos")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", promoId),
  );
}

/** Deletes one never switched on (`promo_was_live` otherwise). */
export async function deletePromo(
  supabase: TypedSupabaseClient,
  promoId: string,
) {
  return toResult(await supabase.from("promos").delete().eq("id", promoId));
}

/** Sets (or, with null, removes) one picture in a promotion's media. */
export async function setPromoMedia(
  supabase: TypedSupabaseClient,
  promoId: string,
  kind: PromoMediaKind,
  value: Json | null,
): Promise<Result<null>> {
  const { data: row, error } = await supabase
    .from("promos")
    .select("media")
    .eq("id", promoId)
    .maybeSingle();
  if (error) return fail("Something went wrong. Try again.");
  if (!row) return fail("We could not find that.");
  const media = {
    ...((row.media ?? {}) as Record<string, Json>),
  };
  if (value === null) delete media[kind];
  else media[kind] = value;
  const result = toResult(
    await supabase.from("promos").update({ media }).eq("id", promoId),
  );
  return result.error ? fail(result.error) : ok(null);
}
