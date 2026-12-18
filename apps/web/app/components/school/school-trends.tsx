/**
 * The overview's two trends (owner, 2026-12-03: "visibility on student
 * learning, progress, statistics ... the value add must be there"):
 *
 *   New students           12 weeks of students joining (paying) and of
 *                          passes ending or students leaving
 *   Passes sold and earned (the owner) 6 months of what learners paid and
 *                          what the school kept after DriveRush and Paystack
 *
 * Each says what it means in a line, then the chart. Streamed: the page
 * draws first (`school_enrolment_weeks`, `school_revenue_months`).
 */
import { Money } from "@workspace/ui/components/ui/money";
import { SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import * as React from "react";
import { Await, Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import {
  type BarSeries,
  GroupedBars,
  GroupedBarsSkeleton,
} from "~/components/charts/grouped-bars";
import { Section } from "~/components/console/shell";
import type { EnrolmentWeek, RevenueMonth } from "~/database/schools/reports";
import { plural } from "~/lib/progress/format";
import {
  enrolmentGroups,
  enrolmentTotals,
  revenueGroups,
} from "~/lib/school/report";

const JOINED: BarSeries[] = [
  { key: "joined", label: "Joined", bar: "bg-rush", soft: "bg-rush/40" },
  { key: "ended", label: "Ended", bar: "bg-ink-3", soft: "bg-ink-3/35" },
];

const MONEY: BarSeries[] = [
  {
    key: "paid",
    label: "Learners paid",
    bar: "bg-kenya-gold",
    soft: "bg-kenya-gold/45",
  },
  {
    key: "earned",
    label: "You earned",
    bar: "bg-kenya-green",
    soft: "bg-kenya-green/45",
  },
];

/** Typical text, unseen, so a waiting line wraps as the real one will. */
const bar = (text: string) => (
  <span className="dr-skeleton rounded-full bg-line box-decoration-clone text-transparent">
    {text}
  </span>
);

/**
 * A trend before it is read (owner, 2026-12-05): its sentence and its chart
 * in their places, as bars, so the page below does not move when it lands.
 */
function Waiting({
  label,
  line,
  series,
  groups,
  caption,
}: {
  label: string;
  line: string;
  series: BarSeries[];
  groups: number;
  caption: string;
}) {
  return (
    <SkeletonGroup label={label} className="contents">
      <p aria-hidden className="m-0 text-[14px] text-ink-2">
        {bar(line)}
      </p>
      <GroupedBarsSkeleton series={series} groups={groups} caption={caption} />
    </SkeletonGroup>
  );
}

const failed = (
  <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
    Did not load. Reload to try again.
  </p>
);

export function NewStudents({ weeks }: { weeks: Promise<EnrolmentWeek[]> }) {
  return (
    <Section
      title="New students"
      description="Each week, students who joined by paying your pass, and students whose pass ended or who left."
    >
      <React.Suspense
        fallback={
          <Waiting
            label="Reading new students"
            line="In 12 weeks, 14 students joined and 2 ended: your class grew by 12."
            series={JOINED}
            groups={12}
            caption="Week of 30 Nov: 3 joined, 1 ended"
          />
        }
      >
        <Await resolve={weeks} errorElement={failed}>
          {(loaded) => {
            const t = enrolmentTotals(loaded);
            return (
              <>
                <p className="m-0 text-[14px] text-ink-2">
                  {t.joined === 0 && t.ended === 0
                    ? "Nobody joined or left in the last 12 weeks."
                    : `In 12 weeks, ${plural(t.joined, "student")} joined and ${t.ended} ended: ${
                        t.change > 0
                          ? `your class grew by ${t.change}.`
                          : t.change < 0
                            ? `your class shrank by ${-t.change}.`
                            : "your class stayed the same size."
                      }`}
                </p>
                <GroupedBars
                  title="New students a week"
                  groups={enrolmentGroups(loaded)}
                  series={JOINED}
                />
              </>
            );
          }}
        </Await>
      </React.Suspense>
    </Section>
  );
}

export function PassesEarned({
  months,
  moneyTo,
}: {
  months: Promise<RevenueMonth[] | null>;
  moneyTo: string;
}) {
  return (
    <Section
      title="Passes sold and earned"
      description="Each month, what your learners paid for your pass, and what you kept after DriveRush's share and Paystack's fee."
    >
      <React.Suspense
        fallback={
          <Waiting
            label="Reading your money"
            line="This month: 14 passes sold, you earned KES 5,461. Your statement"
            series={MONEY}
            groups={6}
            caption="December 2026: KES 9,800 learners paid, KES 5,461 you earned"
          />
        }
      >
        <Await resolve={months} errorElement={failed}>
          {(loaded) => {
            if (!loaded) return null;
            const now = loaded.at(-1);
            return (
              <>
                <p className="m-0 text-[14px] text-ink-2">
                  {now && now.passes > 0 ? (
                    <>
                      This month: {plural(now.passes, "pass", "passes")} sold,
                      you earned{" "}
                      <Money>{kes(Math.round(now.earned_kes))}</Money>.{" "}
                    </>
                  ) : (
                    "No pass sold this month yet. "
                  )}
                  <Link
                    to={moneyTo}
                    className="font-semibold text-rush underline-offset-2 hover:underline"
                  >
                    Your statement
                  </Link>
                </p>
                <GroupedBars
                  title="Passes sold and earned a month"
                  groups={revenueGroups(loaded)}
                  series={MONEY}
                  format={(n) => kes(n)}
                  money
                />
              </>
            );
          }}
        </Await>
      </React.Suspense>
    </Section>
  );
}
