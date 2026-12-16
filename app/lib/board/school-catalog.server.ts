/**
 * The board's schools on the server: `board_schools()` read with the
 * publishable key (the same answer for everyone, so no session), kept in
 * memory for a few minutes, and turned into the board's `Sponsor` shape with
 * full media URLs. The root loader hands the list to every page; a cold,
 * failed or slow read (over 8 seconds, 3 while the build prerenders:
 * `~/lib/build-read.server`) gives an empty list (plain cars), never an
 * error page, and says so (`ok`), so the page marks the list old and the
 * browser asks for it. The
 * same read also gives the public driving-school pages each school's own
 * profile and branches (`loadSchoolProfiles`), which the board does not need,
 * and the schools fully set up, each with its own page and its cars
 * (`loadListedSchools`, owner 2026-12-16).
 */
import { createClient } from "@supabase/supabase-js";

import { getSupabaseServerEnv } from "~/database/env.server";
import { getBoardSchools } from "~/database/schools/board-schools";
import type { Database } from "~/database/types";
import { prerendering, readTimeoutMs } from "~/lib/build-read.server";
import { type PublicSchool, toPublicSchool } from "~/lib/school/public-profile";
import type { ListedSchool } from "~/lib/school-pages";

import { toFleetLivery } from "./fleet";
import { type Sponsor, toSponsor } from "./school-catalog";

/** How long one read serves every request (the CDN keeps /api/board-schools as long). */
export const CATALOG_TTL_MS = 5 * 60_000;
/**
 * The longest one read may take. A slow or sleeping database must not hold a
 * page (or the build's prerender, which gives up at 10 seconds): past this
 * the read counts as failed and the page draws plain cars.
 */
export const CATALOG_READ_TIMEOUT_MS = 8_000;

type Read = {
  list: readonly Sponsor[];
  profiles: ReadonlyMap<string, PublicSchool>;
  /** The schools fully set up, by name: each has its own public page. */
  listed: readonly ListedSchool[];
  /** False when this is the fallback (no read has worked yet). */
  ok: boolean;
};
const EMPTY: Read = { list: [], profiles: new Map(), listed: [], ok: false };

let cached: ({ at: number } & Read) | null = null;
let pending: Promise<Read> | null = null;

async function read(): Promise<Read> {
  const env = getSupabaseServerEnv();
  const client = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            signal: AbortSignal.timeout(readTimeoutMs(CATALOG_READ_TIMEOUT_MS)),
          }),
      },
    },
  );
  const rows = await getBoardSchools(client);
  return {
    list: rows.map((row) => toSponsor(row, env.SUPABASE_URL)),
    profiles: new Map(
      rows.map((row) => [row.slug, toPublicSchool(row, env.SUPABASE_URL)]),
    ),
    listed: rows.flatMap((row) =>
      row.page === true && row.livery
        ? [
            {
              slug: row.slug,
              name: row.name,
              profile: toPublicSchool(row, env.SUPABASE_URL),
              livery: toFleetLivery(
                {
                  ...row.livery,
                  label: "",
                  created_at: "",
                  published_at: null,
                },
                env.SUPABASE_URL,
              ),
            },
          ]
        : [],
    ),
    ok: true,
  };
}

async function load(now: number): Promise<Read> {
  if (cached && now - cached.at < CATALOG_TTL_MS) return cached;
  pending ??= read()
    .then((fresh) => {
      cached = { at: Date.now(), ...fresh };
      return fresh;
    })
    .catch((error: unknown) => {
      console.error("board_schools could not be read", error);
      // At build, the rest of the pages take the fallback without waiting.
      if (!cached && prerendering()) cached = { at: Date.now(), ...EMPTY };
      // Keep serving the last good list; with none, no schools.
      return cached ?? EMPTY;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** The schools, from memory if read in the last few minutes. */
export async function loadBoardSchools(
  now = Date.now(),
): Promise<readonly Sponsor[]> {
  return (await load(now)).list;
}

/** The schools, and whether they are real (`ok`) or the empty fallback. */
export async function readBoardSchools(
  now = Date.now(),
): Promise<{ list: readonly Sponsor[]; ok: boolean }> {
  const { list, ok } = await load(now);
  return { list, ok };
}

/**
 * Each active school's public profile and open branches, by slug, from the
 * same read: what the school itself says on DriveRush. Empty without accounts.
 */
export async function loadSchoolProfiles(
  now = Date.now(),
): Promise<ReadonlyMap<string, PublicSchool>> {
  return (await load(now)).profiles;
}

/**
 * The schools fully set up (owner, 2026-12-16): each has its own public page
 * under `/driving-schools-kenya`, with its profile and its cars. Empty
 * without accounts, or when the read failed.
 */
export async function loadListedSchools(
  now = Date.now(),
): Promise<readonly ListedSchool[]> {
  return (await load(now)).listed;
}

/** For tests: forget the cached list. */
export function forgetBoardSchools() {
  cached = null;
  pending = null;
}
