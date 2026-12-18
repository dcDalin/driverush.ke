/**
 * The weekly hours formula (owner, 2026-12-18; docs/live/economics.md):
 * the app's `liveHours` (the su's settings page, the schools' estimates)
 * and the database's `private.live_hours` (every school's allowance,
 * through `private.live_allowance`) say the same for every input the rules
 * allow. Needs the local stack (`npm run db:reset`).
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { liveHours } from "~/lib/live/allowance";
import { LIVE_LOCK_DAYS } from "~/lib/payments/deal";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  { max: 1, onnotice: () => {} },
);

afterAll(() => sql.end());

const MONEY = [0, 0.5, 10, 96.66, 483.31, 966.63, 4027.62, 25_000];
const STUDENTS = [0, 1, 7, 60, 199, 200, 350];
const FORMULAS = [
  {
    spendShare: 0.5,
    learnerHourKes: 1.5,
    maxLearners: 200,
    minWeeklyClassHours: 1,
  },
  {
    spendShare: 0.35,
    learnerHourKes: 0.97,
    maxLearners: 120,
    minWeeklyClassHours: 0.5,
  },
  {
    spendShare: 1,
    learnerHourKes: 3,
    maxLearners: 500,
    minWeeklyClassHours: 0,
  },
];

describe("the weekly hours formula", () => {
  it("is the same in the app and the database for every input", async () => {
    const cases = FORMULAS.flatMap((f) =>
      MONEY.flatMap((money) =>
        STUDENTS.map((students) => ({ ...f, money, students })),
      ),
    );
    const rows = await sql<
      {
        i: number;
        budget_kes: string;
        learner_hours: string;
        seats: number;
        class_hours: string;
        class_hours_shown: string;
      }[]
    >`
      select c.i, h.*
        from jsonb_to_recordset(${sql.json(cases.map((c, i) => ({ ...c, i })))})
             as c(i integer, money numeric, students integer, "spendShare" numeric,
                  "learnerHourKes" numeric, "maxLearners" integer, "minWeeklyClassHours" numeric)
       cross join lateral private.live_hours(c.money, c.students, c."spendShare",
                                             c."learnerHourKes", c."maxLearners",
                                             c."minWeeklyClassHours") as h
       order by c.i
    `;
    expect(rows).toHaveLength(cases.length);
    for (const row of rows) {
      const c = cases[row.i]!;
      const app = liveHours(c.money, c.students, c);
      const at = `${c.money} KES, ${c.students} students, s ${c.spendShare}, c ${c.learnerHourKes}`;
      expect(app.budgetKes, at).toBe(Number(row.budget_kes));
      expect(app.learnerHours, at).toBe(Number(row.learner_hours));
      expect(app.seats, at).toBe(row.seats);
      expect(app.classHours, at).toBe(Number(row.class_hours));
      expect(app.classHoursShown, at).toBe(Number(row.class_hours_shown));
    }
  });

  it("keeps an owner's live classes on as many days as the database", async () => {
    const [row] = await sql<
      { days: number }[]
    >`select private.live_lock_days() as days`;
    expect(row?.days).toBe(LIVE_LOCK_DAYS);
  });

  it("starts from the settings the migration made", async () => {
    const [row] = await sql<
      {
        spend_share: string;
        learner_hour_kes: string;
        max_learners: number;
        live_percent_default: number;
      }[]
    >`select spend_share, learner_hour_kes, max_learners, live_percent_default from public.live_settings`;
    expect(row).toEqual({
      spend_share: "0.50",
      learner_hour_kes: "1.50",
      max_learners: 200,
      live_percent_default: 10,
    });
  });
});
