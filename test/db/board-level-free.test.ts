/**
 * Which board levels are free without a pass: the app's `levelFree`
 * (`app/lib/board/paywall.ts`, the game and the level lists) and the
 * database's `private.board_level_free` (the follow-up emails: the free
 * road done, `notification_follow_ups.sql`) name the same levels, read
 * from the catalog the app builds (`npm run catalog:build`). Needs the
 * local stack (`npm run db:reset`).
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { levelFree } from "~/lib/board/paywall";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  { max: 1, onnotice: () => {} },
);

afterAll(() => sql.end());

describe("free board levels", () => {
  it("the database frees exactly the levels the app does", async () => {
    const rows = await sql<{ id: string }[]>`
      select id from public.catalog_levels
       where course_id = 'board' and retired_at is null
         and private.board_level_free(id)
       order by position`;
    const app = COURSE_LEVELS.filter(levelFree).map((l) => l.id);
    expect(rows.map((r) => r.id)).toEqual(app);
  });

  it("an unknown level is not free", async () => {
    const [row] = await sql<{ free: boolean }[]>`
      select private.board_level_free('no-such-level') as free`;
    expect(row?.free).toBe(false);
  });
});
