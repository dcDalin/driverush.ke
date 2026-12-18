/**
 * How often a school's bank may change (owner, 2026-12-19): the app's
 * `BANK_RULES` (the words on the Passes page and the console) and the
 * database's `private.bank_rules()` (what it refuses) hold the same
 * numbers. Needs the local stack (`npm run db:reset`).
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { BANK_RULES } from "~/lib/payments/bank-rules";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  { max: 1, onnotice: () => {} },
);

afterAll(() => sql.end());

describe("the bank rules", () => {
  it("are the same in the app and the database", async () => {
    const [row] = await sql<
      {
        keep_days: number;
        max_sends: number;
        window_days: number;
        allow_days: number;
      }[]
    >`select * from private.bank_rules()`;
    expect(row).toEqual({
      keep_days: BANK_RULES.keepDays,
      max_sends: BANK_RULES.maxSends,
      window_days: BANK_RULES.windowDays,
      allow_days: BANK_RULES.allowDays,
    });
  });
});
