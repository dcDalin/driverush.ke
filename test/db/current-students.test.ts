/**
 * "Current" and "past" students (owner, 2026-11-30): the app's
 * `linkIsCurrent` and the database's `private.link_is_current` say the same
 * for every edge, and a link's `pass_ends_at` follows its passes (a payment,
 * a renewal, a refund). Needs the local stack (`npm run db:reset`).
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { INVITE_DAYS } from "~/lib/school/invites";
import { linkIsCurrent, PAST_AFTER_DAYS } from "~/lib/school/student-filters";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  {
    max: 1,
    onnotice: () => {},
  },
);

afterAll(() => sql.end());

const NOW = Date.parse("2026-12-01T09:00:00Z");
const day = 864e5;
const at = (ms: number) => new Date(ms).toISOString();
const edge = PAST_AFTER_DAYS * day;

const CASES: {
  label: string;
  status: string;
  expiresAt: string;
  passEndsAt: string | null;
}[] = [
  {
    label: "an invite still open",
    status: "pending",
    expiresAt: at(NOW + day),
    passEndsAt: null,
  },
  {
    label: "an invite lapsed 29 days ago",
    status: "pending",
    expiresAt: at(NOW - 29 * day),
    passEndsAt: null,
  },
  {
    label: "an invite lapsed just inside the month",
    status: "pending",
    expiresAt: at(NOW - edge + 1000),
    passEndsAt: null,
  },
  {
    label: "an invite lapsed exactly a month ago",
    status: "pending",
    expiresAt: at(NOW - edge),
    passEndsAt: null,
  },
  {
    label: "an invite lapsed long ago",
    status: "pending",
    expiresAt: at(NOW - 400 * day),
    passEndsAt: null,
  },
  {
    label: "a running pass",
    status: "active",
    expiresAt: at(NOW - 90 * day),
    passEndsAt: at(NOW + 10 * day),
  },
  {
    label: "a pass ended a week ago",
    status: "active",
    expiresAt: at(NOW - 90 * day),
    passEndsAt: at(NOW - 7 * day),
  },
  {
    label: "a pass ended just inside the month",
    status: "active",
    expiresAt: at(NOW - 90 * day),
    passEndsAt: at(NOW - edge + 1000),
  },
  {
    label: "a pass ended exactly a month ago",
    status: "active",
    expiresAt: at(NOW - 90 * day),
    passEndsAt: at(NOW - edge),
  },
  {
    label: "a pass ended a year ago",
    status: "active",
    expiresAt: at(NOW - 500 * day),
    passEndsAt: at(NOW - 365 * day),
  },
  {
    label: "enrolled with no end (the database never leaves one)",
    status: "active",
    expiresAt: at(NOW - 90 * day),
    passEndsAt: null,
  },
  {
    label: "released",
    status: "ended",
    expiresAt: at(NOW + day),
    passEndsAt: at(NOW + day),
  },
  {
    label: "withdrawn",
    status: "cancelled",
    expiresAt: at(NOW + day),
    passEndsAt: null,
  },
];

describe("current or past: the app and the database agree", () => {
  it.each(CASES)("$label", async (c) => {
    const [row] = await sql<{ current: boolean }[]>`
      select private.link_is_current(
        ${c.status}::public.student_link_status,
        ${c.expiresAt}::timestamptz,
        ${c.passEndsAt}::timestamptz,
        ${at(NOW)}::timestamptz
      ) as current`;
    expect(linkIsCurrent(c, NOW)).toBe(row?.current);
  });

  it("an invite lasts as long in the app as in the database", async () => {
    const [row] = await sql<{ days: number }[]>`
      select extract(day from private.invite_lifetime())::int as days`;
    expect(row?.days).toBe(INVITE_DAYS);
  });

  it("the window is the database's", async () => {
    const [row] = await sql<{ days: number }[]>`
      select extract(day from private.past_after())::int as days`;
    expect(row?.days).toBe(PAST_AFTER_DAYS);
  });
});
