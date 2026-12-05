/**
 * "Your class this week" on a school's overview (owner, 2026-11-30): who
 * practised against last week, average readiness, who is ready for the test
 * and who needs help; then the students to look at first, where the class
 * is stuck, the commonest mistakes, branch by branch, and minutes a week.
 * Streamed: the page draws first and this fills in (`school_class_overview`).
 */
import * as React from "react";
import { Await, Link } from "react-router";

import { Section, StatTile } from "~/components/console/shell";
import { Badge } from "~/components/ui/badge";
import { SkeletonGroup, SkeletonStat } from "~/components/ui/skeleton";
import type { ClassAlert, ClassOverview } from "~/database/schools/progress";
import { faultName } from "~/lib/board/fault-names";
import { plural, sinceDay } from "~/lib/progress/format";
import { PROGRESS_LIMITS } from "~/lib/progress/limits";
import { schoolPath } from "~/lib/school/nav";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

/** "+3 on last week", "same as last week", "4 fewer than last week". */
function trend(now: number, before: number, noun: string) {
  if (now === before) return "same as last week";
  const diff = Math.abs(now - before);
  return now > before
    ? `${diff} more than last week`
    : `${diff} ${noun === "minutes" ? "less" : "fewer"} than last week`;
}

const ALERT: Record<
  ClassAlert["kind"],
  { label: string; variant: "amber" | "outline" | "blue" | "green" }
> = {
  stuck: { label: "Stuck", variant: "amber" },
  inactive: { label: "Not practising", variant: "outline" },
  ending: { label: "Pass ending", variant: "blue" },
  ready: { label: "Ready", variant: "green" },
};

function alertLine(alert: ClassAlert) {
  switch (alert.kind) {
    case "stuck":
      return `Keeps failing ${alert.detail ?? "a driving task"}`;
    case "inactive":
      return alert.at
        ? `Last practised ${sinceDay(alert.at)}`
        : "Has not practised yet";
    case "ending":
      return alert.at
        ? `Pass ends ${DATE.format(new Date(alert.at))}`
        : "Pass ends soon";
    case "ready":
      return "Ready for the NTSA test: book them in";
  }
}

function Alerts({
  schoolId,
  alerts,
}: {
  schoolId: string;
  alerts: ClassAlert[];
}) {
  if (alerts.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        Nobody needs you this week: everyone is practising.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      {alerts.map((alert) => (
        <li key={`${alert.kind}:${alert.link_id}`}>
          <Link
            to={schoolPath(schoolId, `students/${alert.link_id}`)}
            prefetch="intent"
            className="flex items-center justify-between gap-3 px-5 py-3.5 outline-none hover:bg-paper-2 focus-visible:bg-paper-2"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">{alert.name}</span>
              <span className="block truncate text-[13px] text-ink-3">
                {alertLine(alert)}
              </span>
            </span>
            <Badge variant={ALERT[alert.kind].variant}>
              {ALERT[alert.kind].label}
            </Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Minutes practised a week, eight weeks, as bars. */
function WeeklyMinutes({ weeks }: { weeks: ClassOverview["weeks"] }) {
  const top = Math.max(1, ...weeks.map((w) => w.minutes));
  return (
    <div
      className="flex h-40 items-end gap-2 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5"
      role="img"
      aria-label={`Minutes practised a week: ${weeks.map((w) => `${DATE.format(new Date(w.week))} ${w.minutes}`).join(", ")}`}
    >
      {weeks.map((w, i) => (
        <div
          key={w.week}
          className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
        >
          <span className="text-[11px] text-ink-3 tabular-nums">
            {w.minutes}
          </span>
          <span
            className={
              i === weeks.length - 1
                ? "w-full rounded-t bg-rush"
                : "w-full rounded-t bg-rush/45"
            }
            style={{ height: `${Math.max(2, (w.minutes / top) * 100)}%` }}
          />
          <span className="truncate text-[11px] text-ink-3">
            {DATE.format(new Date(w.week))}
          </span>
        </div>
      ))}
    </div>
  );
}

function ListCard({
  empty,
  rows,
}: {
  empty: string;
  rows: { key: string; label: string; value: string }[];
}) {
  if (rows.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        {empty}
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      {rows.map((row) => (
        <li
          key={row.key}
          className="flex items-center justify-between gap-3 px-5 py-3 text-[14px]"
        >
          <span className="min-w-0 truncate">{row.label}</span>
          <span className="shrink-0 text-ink-3 tabular-nums">{row.value}</span>
        </li>
      ))}
    </ul>
  );
}

function ClassBody({
  schoolId,
  o,
  multiBranch,
}: {
  schoolId: string;
  o: ClassOverview;
  multiBranch: boolean;
}) {
  const roster = (show: string) =>
    `${schoolPath(schoolId, "students")}?show=${show}`;
  const attention = o.stuck + o.inactive;
  if (o.enrolled === 0 && o.ended === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        Once your students pay their pass, their practice shows here: who is
        practising, who is stuck and who is ready for the test.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-10 sm:gap-12">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Practised"
          value={`${o.practised_week} of ${o.enrolled}`}
          note={trend(o.practised_week, o.practised_last_week, "students")}
          to={schoolPath(schoolId, "students")}
        />
        <StatTile
          label="Average readiness"
          value={`${o.avg_readiness}%`}
          note={`${o.minutes_week} minutes practised this week`}
          to={`${schoolPath(schoolId, "students")}?sort=readiness`}
        />
        <StatTile
          label="Ready for the test"
          value={o.ready}
          tone={o.ready > 0 ? "good" : "neutral"}
          note={`${PROGRESS_LIMITS.readyReadiness}% readiness or more`}
          to={roster("ready")}
        />
        <StatTile
          label="Need you"
          value={attention}
          tone={attention > 0 ? "warn" : "neutral"}
          note={`${o.stuck} stuck, ${o.inactive} not practising`}
          to={roster(o.stuck > 0 ? "stuck" : "inactive")}
        />
      </div>
      <div className="grid gap-x-8 gap-y-10 sm:gap-y-12 lg:grid-cols-2">
        <Section
          title="Look at these first"
          description="Stuck, not practising, a pass ending, or ready to book."
        >
          <Alerts schoolId={schoolId} alerts={o.alerts} />
        </Section>
        <Section
          title="Minutes a week"
          description="All your students' practice, the last eight weeks."
        >
          <WeeklyMinutes weeks={o.weeks} />
        </Section>
        <Section
          title="Where the class is stuck"
          description="The level each stuck student keeps failing."
        >
          <ListCard
            empty="Nobody is stuck."
            rows={o.stuck_levels.map((s) => ({
              key: s.title,
              label: s.title,
              value: plural(s.count, "student"),
            }))}
          />
        </Section>
        <Section
          title="Commonest mistakes"
          description="Road rules your students break most on the board: worth a word in class."
        >
          <ListCard
            empty="No mistakes yet."
            rows={o.mistakes.map((m) => ({
              key: m.rule,
              label: faultName(m.rule),
              value: `${m.count} by ${plural(m.students, "student")}`,
            }))}
          />
        </Section>
        {multiBranch ? (
          <Section title="Branch by branch">
            <ListCard
              empty="No students yet."
              rows={o.branches.map((b) => ({
                key: b.branch_id,
                label: b.name,
                value: `${plural(b.students, "student")} · ${b.avg_readiness}% · ${b.practised_week} practised`,
              }))}
            />
          </Section>
        ) : null}
      </div>
    </div>
  );
}

export function ClassThisWeek({
  schoolId,
  overview,
  multiBranch,
}: {
  schoolId: string;
  overview: Promise<ClassOverview>;
  multiBranch: boolean;
}) {
  return (
    <Section
      title="Your class this week"
      description="From your students' practice on DriveRush, updated as they practise."
    >
      <React.Suspense
        fallback={
          <SkeletonGroup
            label="Reading your class"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            {[0, 1, 2, 3].map((i) => (
              <SkeletonStat key={i} />
            ))}
          </SkeletonGroup>
        }
      >
        <Await
          resolve={overview}
          errorElement={
            <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
              Your class did not load. Reload to try again.
            </p>
          }
        >
          {(o) => (
            <ClassBody schoolId={schoolId} o={o} multiBranch={multiBranch} />
          )}
        </Await>
      </React.Suspense>
    </Section>
  );
}
