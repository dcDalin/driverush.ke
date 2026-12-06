/**
 * Reads longer than the API gives at once (`max_rows = 1000` in
 * `supabase/config.toml`, owner 2026-12-06): a request for more is cut to
 * 1,000 rows without a word, so a list that can pass that reads in pages.
 */
import { type DbError, orThrow } from "./result";

/**
 * Every row of a read the API answers at most `PAGE_ROWS` at a time
 * (`max_rows` in `supabase/config.toml`): pages in a stable order until one
 * comes back short, so a school of more than a thousand current students is
 * never cut off without a word. Stops at `MAX_PAGES` (20,000 rows).
 */
export const PAGE_ROWS = 1000;
const MAX_PAGES = 20;

export async function readAllPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: DbError | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const from = i * PAGE_ROWS;
    const got = orThrow(await page(from, from + PAGE_ROWS - 1)) ?? [];
    rows.push(...got);
    if (got.length < PAGE_ROWS) break;
  }
  return rows;
}
