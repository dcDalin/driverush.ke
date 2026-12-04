/**
 * Uploads a school's livery folder (seed/fixtures/liveries/<slug>/, written
 * by `npm run build:sponsors` and the thumb and still scripts) to the
 * school-media bucket and returns the `school_liveries` row that names it.
 *
 * Every file is stored at `<school_id>/livery/<sha256, 16 hex>.<ext>`: the
 * same bytes always land at the same path, so a file already in the bucket is
 * not sent again (one listing per school tells which), and a phone that has
 * it cached keeps it. Files are cached for a year (`cacheControl`), safe
 * because a path never changes meaning.
 *
 * Used by the seed (local) and `npm run livery:publish` (local or hosted).
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";

import type { Database, Json } from "~/database/types";
import { planLivery } from "~/lib/board/livery-files";

export const BUCKET = "school-media";
const YEAR = "31536000";

const TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

export type LiveryMeta = {
  label: string;
  base: string;
  rail: { gold: string; red: string };
  topBoard: { width: number; height: number; cut: number; edge: string };
  brand: { paint: string; ink: string };
  note?: string;
};

export type UploadCount = { uploaded: number; kept: number; pruned?: number };

type Admin = SupabaseClient<Database>;

/** The content name of a file: 16 hex of its sha256, and its extension. */
export function contentName(bytes: Buffer, file: string) {
  const ext = extname(file).toLowerCase().replace(".jpeg", ".jpg");
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  return `${hash}${ext}`;
}

/** Names already in a school's folder of the bucket. */
async function storedNames(admin: Admin, folder: string) {
  const names = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage
      .from(BUCKET)
      .list(folder, { limit: 1000, offset });
    if (error) throw new Error(`Listing ${folder}: ${error.message}`);
    for (const item of data) names.add(item.name);
    if (data.length < 1000) return names;
  }
}

/**
 * Puts files into `<school_id>/<kind>/`, skipping those already there.
 * Returns each file's stored path, by its name in the folder.
 */
export async function uploadFiles(
  admin: Admin,
  schoolId: string,
  kind: "livery" | "logo",
  files: { key: string; file: string }[],
  count: UploadCount,
) {
  const folder = `${schoolId}/${kind}`;
  const stored = await storedNames(admin, folder);
  const paths: Record<string, string> = {};
  for (const { key, file } of files) {
    const bytes = readFileSync(file);
    const name = contentName(bytes, file);
    const contentType = TYPES[extname(file).toLowerCase()];
    if (!contentType)
      throw new Error(`Not a picture the bucket takes: ${file}`);
    if (!stored.has(name)) {
      const { error } = await admin.storage
        .from(BUCKET)
        .upload(`${folder}/${name}`, bytes, {
          contentType,
          cacheControl: YEAR,
          upsert: false,
        });
      if (error && !/exists/i.test(error.message)) {
        throw new Error(`Uploading ${file}: ${error.message}`);
      }
      stored.add(name);
      count.uploaded += 1;
    } else {
      count.kept += 1;
    }
    paths[key] = `${folder}/${name}`;
  }
  return paths;
}

/** Width and height of a picture, for a { path, width, height } reference. */
export async function sizeOf(file: string) {
  const { width, height } = await sharp(file).metadata();
  if (!width || !height) throw new Error(`No size for ${file}`);
  return { width, height };
}

/**
 * The livery folder's files, checked: a missing one stops the upload. The
 * same plan as the console's folder upload (`planLivery`), so both take the
 * same names, old and new.
 */
export function liveryFiles(dir: string) {
  const metaFile = join(dir, "livery.json");
  if (!existsSync(metaFile)) throw new Error(`Missing ${metaFile}`);
  const meta = JSON.parse(readFileSync(metaFile, "utf8")) as LiveryMeta;
  const inside = (sub: string) =>
    existsSync(join(dir, sub))
      ? readdirSync(join(dir, sub)).map((f) => `${sub}/${f}`)
      : [];
  const plan = planLivery([
    ...readdirSync(dir),
    ...inside("thumbs"),
    ...inside("stills"),
  ]);
  if (plan.missing.length > 0) {
    throw new Error(`Missing in ${dir}: ${plan.missing.join(", ")}`);
  }
  return {
    meta,
    cars: plan.cars,
    files: plan.parts.map((p) => ({ key: p.key, file: join(dir, p.name) })),
  };
}

/**
 * Uploads a livery folder and returns the row to insert into
 * `school_liveries` (a draft; publishing is a separate step).
 */
export async function uploadLivery(
  admin: Admin,
  schoolId: string,
  dir: string,
  count: UploadCount,
) {
  const { meta, cars, files } = liveryFiles(dir);
  const paths = await uploadFiles(admin, schoolId, "livery", files, count);
  const at = (key: string) => {
    const path = paths[key];
    if (!path) throw new Error(`No upload for ${key}`);
    return path;
  };
  const prefixed = (prefix: string) =>
    Object.fromEntries(
      Object.entries(paths)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, path]) => [key.slice(prefix.length), path]),
    );
  // No roof board in the folder: a livery for cars that wear none.
  const roof = files.find((f) => f.key === "top_board");
  const top = roof ? await sizeOf(roof.file) : null;
  return {
    meta,
    row: {
      school_id: schoolId,
      label: meta.label,
      base_color: meta.base,
      rail: meta.rail as NonNullable<Json>,
      paint: Object.fromEntries(
        cars.map((car) => [
          car,
          { hi: at(`paint:${car}:hi`), lo: at(`paint:${car}:lo`) },
        ]),
      ) as NonNullable<Json>,
      top_board: top
        ? ({
            path: at("top_board"),
            ...top,
            metres: {
              width: meta.topBoard.width,
              height: meta.topBoard.height,
            },
            cut: meta.topBoard.cut,
            edge: meta.topBoard.edge,
          } as NonNullable<Json>)
        : null,
      banner: { hi: at("banner:hi"), lo: at("banner:lo") } as NonNullable<Json>,
      posters: {
        logo: at("poster:logo"),
        lessons: at("poster:lessons"),
      } as NonNullable<Json>,
      marks: {
        full: at("marks:full"),
        mono: at("marks:mono"),
      } as NonNullable<Json>,
      thumbs: prefixed("thumb:") as NonNullable<Json>,
      stills: prefixed("still:") as NonNullable<Json>,
    } satisfies Database["public"]["Tables"]["school_liveries"]["Insert"],
  };
}

/**
 * Uploads a logo (and its white version) for a school's profile and records
 * it with school_set_logo, as the dashboard's upload does. Returns the paths
 * it replaced.
 */
export async function uploadLogos(
  admin: Admin,
  schoolId: string,
  logos: { logo?: string; logo_mono?: string },
  count: UploadCount,
) {
  const entries = Object.entries(logos).filter(
    (e): e is [string, string] => typeof e[1] === "string",
  );
  const paths = await uploadFiles(
    admin,
    schoolId,
    "logo",
    entries.map(([key, file]) => ({ key, file })),
    count,
  );
  for (const [kind, file] of entries) {
    const { width, height } = await sizeOf(file);
    const { error } = await admin.rpc("school_set_logo", {
      p_school_id: schoolId,
      p_kind: kind,
      p_ref: { path: paths[kind]!, width, height },
      p_actor: null as unknown as string,
    });
    if (error) throw new Error(`school_set_logo ${kind}: ${error.message}`);
  }
}

/**
 * Removes the folders of schools that no longer exist (a reset gives every
 * school a new id), through the Storage API so the files go too: deleting
 * `storage.objects` rows in SQL would leave them behind.
 */
export async function pruneOrphanFolders(admin: Admin, schoolIds: Set<string>) {
  const { data: folders, error } = await admin.storage
    .from(BUCKET)
    .list("", { limit: 1000 });
  if (error) throw new Error(`Listing ${BUCKET}: ${error.message}`);
  let removed = 0;
  for (const folder of folders) {
    if (schoolIds.has(folder.name)) continue;
    for (const kind of ["livery", "logo"]) {
      const names = await storedNames(admin, `${folder.name}/${kind}`);
      const paths = [...names].map((name) => `${folder.name}/${kind}/${name}`);
      for (let i = 0; i < paths.length; i += 100) {
        const { error: removeError } = await admin.storage
          .from(BUCKET)
          .remove(paths.slice(i, i + 100));
        if (removeError)
          throw new Error(`Removing old files: ${removeError.message}`);
      }
      removed += paths.length;
    }
  }
  return removed;
}
