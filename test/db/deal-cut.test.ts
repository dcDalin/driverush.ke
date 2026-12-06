/**
 * DriveRush's cut of a school pass (owner, 2026-12-06): a whole percentage
 * of the school's price, rounded down to the shilling. The app's `cutOf`
 * (the deal's words, the price modal, the console's Change deal) and the
 * database's `private.percent_of` (every checkout, through
 * `private.deal_cut_kes`) say the same for every price and percentage the
 * rules allow. Needs the local stack (`npm run db:reset`).
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { cutOf } from "~/lib/payments/deal";
import {
  DEAL_PERCENT_DEFAULT,
  DEAL_PERCENT_MAX,
  DEAL_PERCENT_MIN,
  SCHOOL_MIN_PRICE_KES,
} from "~/schemas/billing";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  {
    max: 1,
    onnotice: () => {},
  },
);

afterAll(() => sql.end());

const PRICES = [100, 101, 333, 599, 600, 699, 700, 999, 1000, 1499, 25_000];
const PERCENTS = [
  DEAL_PERCENT_MIN,
  15,
  20,
  DEAL_PERCENT_DEFAULT,
  33,
  DEAL_PERCENT_MAX,
];

describe("DriveRush's cut of a school pass", () => {
  it("is the same in the app and the database for every price and percentage", async () => {
    const pairs = PRICES.flatMap((price) =>
      PERCENTS.map((percent) => ({ price, percent })),
    );
    const rows = await sql<{ price: number; percent: number; cut: number }[]>`
      select p.price, p.percent, private.percent_of(p.price, p.percent) as cut
        from jsonb_to_recordset(${sql.json(pairs)}) as p(price integer, percent integer)
    `;
    expect(rows).toHaveLength(pairs.length);
    for (const row of rows) {
      expect(
        cutOf(row.price, row.percent),
        `${row.percent}% of ${row.price}`,
      ).toBe(row.cut);
    }
  });

  it("follows the plan the database was built with", async () => {
    const [plan] = await sql<{ percent: number; min: number }[]>`
      select (limits ->> 'default_percent')::int as percent,
             (limits ->> 'min_school_price_kes')::int as min
        from public.plans where code = 'school_pass'
    `;
    expect(plan).toEqual({
      percent: DEAL_PERCENT_DEFAULT,
      min: SCHOOL_MIN_PRICE_KES,
    });
  });

  it("never takes the whole of the lowest price", () => {
    expect(cutOf(SCHOOL_MIN_PRICE_KES, DEAL_PERCENT_MAX)).toBeLessThan(
      SCHOOL_MIN_PRICE_KES,
    );
    expect(cutOf(SCHOOL_MIN_PRICE_KES, DEAL_PERCENT_MIN)).toBeGreaterThan(0);
  });
});
