/**
 * The schools' cars: each livery with every school-media path its cars
 * wear, for the school's "Your cars" page and the console's liveries.
 *
 * Row level security decides what each person gets (no function of its
 * own): anyone reads a school's live livery, staff read every one, drafts
 * and retired ones included (`school_liveries` policies). So a school's
 * owner and admins see the livery on the board now; staff see all of them.
 * Reads throw.
 */
import { BoardLiverySchema } from "@workspace/board-3d/school-schema";
import { z } from "zod";

import { orThrow } from "../result";
import type { TypedSupabaseClient } from "../types";

const COLUMNS =
  "id, status, label, created_at, published_at, base_color, rail, paint, top_board, banner, posters, marks, thumbs";

export const FleetRowSchema = BoardLiverySchema.extend({
  label: z.string(),
  created_at: z.string(),
  published_at: z.string().nullable(),
});
export type FleetRow = z.infer<typeof FleetRowSchema>;

/** Rows that pass the check; a bad one is left out (and reported), not a break. */
function parseRows<T>(rows: unknown[], schema: z.ZodType<T>): T[] {
  return rows.flatMap((row) => {
    const parsed = schema.safeParse(row);
    if (parsed.success) return [parsed.data];
    console.warn("school_liveries: a livery was left out", parsed.error.issues);
    return [];
  });
}

const ORDER = { live: 0, draft: 1, retired: 2 } as const;

/**
 * One school's liveries the caller may see, the live one first, then the
 * newest: the live one only for the school, every one for staff.
 */
export async function getSchoolFleet(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<FleetRow[]> {
  const rows = orThrow(
    await supabase
      .from("school_liveries")
      .select(COLUMNS)
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false })
      .limit(20),
  );
  return parseRows(rows, FleetRowSchema).sort(
    (a, b) => ORDER[a.status] - ORDER[b.status],
  );
}

export const FLEET_PAGE_SIZE = 12;

export const FleetSchoolSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(["setup", "active", "suspended", "archived"]),
});

const FleetListRowSchema = FleetRowSchema.extend({
  school: FleetSchoolSchema,
});
export type FleetListRow = z.infer<typeof FleetListRowSchema>;

export type FleetPage = {
  liveries: FleetListRow[];
  total: number;
  pages: number;
  page: number;
};

/** What a search may hold: PostgREST's filter grammar's own characters go. */
export function fleetSearchTerm(q: string): string {
  return q.replace(/[%_,()*\\]/g, " ").trim();
}

/**
 * Every school's liveries for staff (`/console/liveries`), a page at a time:
 * live ones, drafts, or both (retired ones only when asked), the newest
 * first, searched by the school's name.
 */
export async function listFleet(
  supabase: TypedSupabaseClient,
  {
    search,
    status,
    page,
  }: {
    search: string;
    status: "any" | "live" | "draft" | "retired";
    page: number;
  },
): Promise<FleetPage> {
  let query = supabase
    .from("school_liveries")
    .select(`${COLUMNS}, school:schools!inner(id, name, slug, status)`, {
      count: "exact",
    });
  query =
    status === "any"
      ? query.in("status", ["live", "draft"])
      : query.eq("status", status);
  const term = fleetSearchTerm(search);
  if (term) query = query.ilike("school.name", `%${term}%`);
  const from = (page - 1) * FLEET_PAGE_SIZE;
  const read = await query
    .order("created_at", { ascending: false })
    .range(from, from + FLEET_PAGE_SIZE - 1);
  // A page past the end (the list shrank under a shared link): the first.
  if (read.error?.code === "PGRST103" && page > 1) {
    return listFleet(supabase, { search, status, page: 1 });
  }
  const rows = orThrow(read);
  const total = read.count ?? rows.length;
  return {
    liveries: parseRows(rows, FleetListRowSchema),
    total,
    pages: Math.max(1, Math.ceil(total / FLEET_PAGE_SIZE)),
    page,
  };
}
