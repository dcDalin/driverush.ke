/**
 * Publishes a promotion fixture (seed/fixtures/promos/<slug>/promo.json and
 * its pictures) the way staff make one in the console: as a DriveRush staff
 * session, through row level security, so the database's own rules (the
 * 5-livery cap, the pictures a promotion needs to go live) decide.
 *
 * 1. the advertiser: the school's (by slug) or the company's (by name),
 *    made if missing;
 * 2. the promotion by slug, made switched off if missing, its title,
 *    colours, weight and deal set;
 * 3. its pictures uploaded to promo-media at
 *    `<promo_id>/<kind>/<sha256, 16 hex>.<ext>` (files already there are
 *    not sent again) and written to `media`;
 * 4. its places switched on (ads);
 * 5. with `live`, switched on.
 *
 * Used by `npm run promo:publish <slug>` and the full demo seed.
 */
import { existsSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { z } from "zod";

import type { Database, Json } from "~/database/types";
import { PROMO_MEDIA_KINDS, PROMO_WRAP_CARS } from "~/schemas/promos";

import { contentName, type UploadCount } from "./media";

export const PROMO_BUCKET = "promo-media";
const YEAR = "31536000";
const TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

type Staff = SupabaseClient<Database>;

const Hex = z.string().regex(/^#[0-9a-f]{6}$/);
const FileRef = z.object({ file: z.string() });
const Wrap = z.object({ hi: z.string(), lo: z.string() });

/** promo.json: the promotion, its advertiser, and its pictures by slot. */
export const PromoFixtureSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: z.string().min(2).max(80),
  kind: z.enum(["livery", "ad"]),
  note: z.string().optional(),
  advertiser: z.object({
    name: z.string().min(2).max(120),
    kind: z.enum(["school", "company"]),
    /** A school advertiser's school, by slug. */
    school: z.string().optional(),
    contactName: z.string().optional(),
    contactEmail: z.email().optional(),
    notes: z.string().optional(),
  }),
  colours: z.object({ paint: Hex, ink: Hex }),
  weight: z.number().int().min(1).max(10).default(5),
  deal: z
    .object({
      amountKes: z.number().int().min(0).optional(),
      paidUntil: z.string().optional(),
    })
    .default({}),
  useSchoolLivery: z.boolean().default(false),
  media: z.object({
    /** The saloon's wrap: the one a livery needs. */
    wrap: Wrap.optional(),
    /**
     * Other vehicles' wraps (owner, 2026-12-04: Faras wraps its hatchbacks,
     * SUVs and pickups too), stored as `wrap_<car>`.
     */
    wraps: z.partialRecord(z.enum(PROMO_WRAP_CARS), Wrap).default({}),
    /** Leave out for cars with no roof board (a ride-hailing partner). */
    top_board: FileRef.extend({
      metres: z.object({ width: z.number(), height: z.number() }),
      cut: z.number(),
      edge: Hex,
    }).optional(),
    billboard: FileRef.optional(),
    shop_board: FileRef.optional(),
    logo: FileRef.optional(),
    banner: FileRef.optional(),
  }),
  placements: z
    .array(
      z.enum([
        "billboard",
        "shop_board",
        "roof_board",
        "board_room_banner",
        "lesson_card",
      ]),
    )
    .default([]),
});
export type PromoFixture = z.infer<typeof PromoFixtureSchema>;

export function readPromoFixture(dir: string): PromoFixture {
  const file = join(dir, "promo.json");
  if (!existsSync(file)) throw new Error(`Missing ${file}`);
  return PromoFixtureSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`${what}: ${error?.message ?? "no answer"}`);
}

async function findOrMakeAdvertiser(staff: Staff, fixture: PromoFixture) {
  const a = fixture.advertiser;
  let schoolId: string | null = null;
  if (a.kind === "school") {
    if (!a.school) throw new Error("A school advertiser names its school.");
    const { data: school, error } = await staff
      .from("schools")
      .select("id")
      .eq("slug", a.school)
      .maybeSingle();
    if (error) fail("schools", error);
    if (!school) throw new Error(`No school with the slug ${a.school}.`);
    schoolId = school.id;
  }
  const lookup = staff.from("advertisers").select("id");
  const { data: found, error } = await (
    schoolId
      ? lookup.eq("school_id", schoolId)
      : lookup.eq("kind", "company").eq("name", a.name)
  ).maybeSingle();
  if (error) fail("advertisers", error);
  const fields = {
    name: a.name,
    contact_name: a.contactName ?? null,
    contact_email: a.contactEmail ?? null,
    notes: a.notes ?? null,
  };
  if (found) {
    const { error: updateError } = await staff
      .from("advertisers")
      .update({ ...fields, archived_at: null })
      .eq("id", found.id);
    if (updateError) fail("advertiser update", updateError);
    return found.id;
  }
  const { data: made, error: insertError } = await staff
    .from("advertisers")
    .insert({ ...fields, kind: a.kind, school_id: schoolId })
    .select("id")
    .single();
  if (insertError || !made) fail("advertiser insert", insertError);
  return made.id;
}

async function storedNames(staff: Staff, folder: string) {
  const { data, error } = await staff.storage
    .from(PROMO_BUCKET)
    .list(folder, { limit: 1000 });
  if (error) fail(`listing ${folder}`, error);
  return new Set(data.map((item) => item.name));
}

/** Uploads one picture into the promotion's folder; returns its path. */
async function upload(
  staff: Staff,
  promoId: string,
  kind: string,
  file: string,
  count: UploadCount,
  known: Map<string, Set<string>>,
) {
  const contentType = TYPES[extname(file).toLowerCase()];
  if (!contentType) throw new Error(`Not a picture the bucket takes: ${file}`);
  const bytes = readFileSync(file);
  const name = contentName(bytes, file);
  const folder = `${promoId}/${kind}`;
  let stored = known.get(folder);
  if (!stored) {
    stored = await storedNames(staff, folder);
    known.set(folder, stored);
  }
  if (stored.has(name)) {
    count.kept += 1;
  } else {
    const { error } = await staff.storage
      .from(PROMO_BUCKET)
      .upload(`${folder}/${name}`, bytes, {
        contentType,
        cacheControl: YEAR,
        upsert: false,
      });
    if (error && !/exists|duplicate/i.test(error.message)) {
      fail(`uploading ${file}`, error);
    }
    stored.add(name);
    count.uploaded += 1;
  }
  return `${folder}/${name}`;
}

async function sizeOf(file: string) {
  const { width, height } = await sharp(file).metadata();
  if (!width || !height) throw new Error(`No size for ${file}`);
  return { width, height };
}

export type PublishedPromo = { id: string; live: boolean };

export async function publishPromo(
  staff: Staff,
  dir: string,
  { live, count }: { live: boolean; count: UploadCount },
): Promise<PublishedPromo> {
  const fixture = readPromoFixture(dir);
  const at = (file: string) => resolve(dir, file);
  const advertiserId = await findOrMakeAdvertiser(staff, fixture);

  // 2. The promotion, by slug.
  const fields = {
    title: fixture.title,
    paint: fixture.colours.paint,
    ink: fixture.colours.ink,
    weight: fixture.weight,
    amount_kes: fixture.deal.amountKes ?? null,
    paid_until: fixture.deal.paidUntil ?? null,
    use_school_livery: fixture.useSchoolLivery,
    archived_at: null,
  };
  const { data: existing, error } = await staff
    .from("promos")
    .select("id, kind, advertiser_id")
    .eq("slug", fixture.slug)
    .maybeSingle();
  if (error) fail("promos", error);
  let promoId: string;
  if (existing) {
    if (
      existing.kind !== fixture.kind ||
      existing.advertiser_id !== advertiserId
    ) {
      throw new Error(
        `${fixture.slug} exists with another kind or advertiser. Archive it and use a new slug.`,
      );
    }
    const { error: updateError } = await staff
      .from("promos")
      .update(fields)
      .eq("id", existing.id);
    if (updateError) fail("promo update", updateError);
    promoId = existing.id;
  } else {
    const { archived_at: _archived, ...insertFields } = fields;
    const { data: made, error: insertError } = await staff
      .from("promos")
      .insert({
        ...insertFields,
        slug: fixture.slug,
        kind: fixture.kind,
        advertiser_id: advertiserId,
      })
      .select("id")
      .single();
    if (insertError || !made) fail("promo insert", insertError);
    promoId = made.id;
  }

  // 3. Its pictures.
  const known = new Map<string, Set<string>>();
  const put = (kind: string, file: string) =>
    upload(staff, promoId, kind, at(file), count, known);
  const ref = async (kind: string, file: string) => ({
    path: await put(kind, file),
    ...(await sizeOf(at(file))),
  });
  const m = fixture.media;
  const media: Record<string, Json> = {};
  if (m.wrap) {
    media.wrap = {
      hi: await put("wrap", m.wrap.hi),
      lo: await put("wrap", m.wrap.lo),
    };
  }
  for (const car of PROMO_WRAP_CARS) {
    const wrap = m.wraps[car];
    if (!wrap) continue;
    const kind = `wrap_${car}`;
    media[kind] = {
      hi: await put(kind, wrap.hi),
      lo: await put(kind, wrap.lo),
    };
  }
  if (m.top_board) {
    media.top_board = {
      ...(await ref("top_board", m.top_board.file)),
      metres: m.top_board.metres,
      cut: m.top_board.cut,
      edge: m.top_board.edge,
    };
  }
  for (const kind of ["billboard", "shop_board", "logo", "banner"] as const) {
    const picked = m[kind];
    if (picked) media[kind] = await ref(kind, picked.file);
  }
  const { error: mediaError } = await staff
    .from("promos")
    .update({ media })
    .eq("id", promoId);
  if (mediaError) fail("promo media", mediaError);

  // 4. Its places.
  if (fixture.placements.length > 0) {
    const { error: placeError } = await staff.from("promo_placements").upsert(
      fixture.placements.map((slot) => ({
        promo_id: promoId,
        slot,
        active: true,
      })),
    );
    if (placeError) fail("promo placements", placeError);
  }

  // 5. On.
  if (live) {
    const { error: liveError } = await staff
      .from("promos")
      .update({ active: true })
      .eq("id", promoId);
    if (liveError) fail(`switching ${fixture.slug} on`, liveError);
  }
  return { id: promoId, live };
}

/** Removes promo-media folders of promotions that no longer exist (a reset). */
export async function pruneOrphanPromoFolders(
  staff: Staff,
  promoIds: Set<string>,
) {
  const { data: folders, error } = await staff.storage
    .from(PROMO_BUCKET)
    .list("", { limit: 1000 });
  if (error) fail(`listing ${PROMO_BUCKET}`, error);
  let removed = 0;
  for (const folder of folders) {
    if (promoIds.has(folder.name)) continue;
    for (const kind of PROMO_MEDIA_KINDS) {
      const names = await storedNames(staff, `${folder.name}/${kind}`);
      const paths = [...names].map((n) => `${folder.name}/${kind}/${n}`);
      if (paths.length === 0) continue;
      const { error: removeError } = await staff.storage
        .from(PROMO_BUCKET)
        .remove(paths);
      if (removeError) fail("removing old promotion files", removeError);
      removed += paths.length;
    }
  }
  return removed;
}
