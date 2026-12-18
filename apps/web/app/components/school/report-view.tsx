/**
 * A school's month on one page (owner, 2026-12-03: "driving school admins
 * also want reports on students, revenue etc. Since most of them don't
 * have solid record keeping"): the month in a sentence, its figures each
 * with what it means, the money (the owner's and staff's only), the top
 * learners, who needs help, and branch by branch. It prints on its own
 * (`report.css`: only `.report-print` goes to paper) and downloads as a
 * CSV. The school's Reports page and the console's school Reports tab
 * draw it (`school_report`).
 */
import "./report.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { DownloadIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { Section, StatTile } from "~/components/console/shell";
import { FilterSelect } from "~/components/list/filter-select";
import type { SchoolReport } from "~/database/schools/reports";
import { plural } from "~/lib/progress/format";
import {
  helpLine,
  hoursMinutes,
  monthLabel,
  reportSentence,
} from "~/lib/school/report";

/** The month picker, Print and the CSV: above the report, never printed. */
export function ReportActions({
  months,
  csvHref,
}: {
  months: { value: string; label: string }[];
  csvHref: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden [&_[data-slot=button]]:rounded-full">
      <FilterSelect
        param="month"
        label="Month"
        options={months}
        className="w-48"
      />
      <Button type="button" variant="paper" onClick={() => window.print()}>
        Print
      </Button>
      <Button asChild variant="paper">
        <a href={csvHref} download>
          <Icon icon={DownloadIcon} size={16} />
          Download CSV
        </a>
      </Button>
    </div>
  );
}

function List({
  rows,
  empty,
}: {
  rows: { key: string; name: string; line: string; to?: string }[];
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        {empty}
      </p>
    );
  }
  return (
    <ol className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      {rows.map((row, i) => {
        const body = (
          <>
            <span className="w-5 shrink-0 text-[13px] text-ink-3 tabular-nums">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{row.name}</span>
              <span className="block text-[13px] text-ink-3">{row.line}</span>
            </span>
          </>
        );
        return (
          <li key={row.key}>
            {row.to ? (
              <Link
                to={row.to}
                prefetch="intent"
                className="flex items-center gap-3 px-5 py-3 outline-none hover:bg-paper-2 focus-visible:bg-paper-2"
              >
                {body}
              </Link>
            ) : (
              <div className="flex items-center gap-3 px-5 py-3">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The figures' labels and notes, shared with the skeleton. */
const FIGURES = [
  { label: "Students", note: "had a pass running in the month" },
  { label: "New students", note: "joined by paying your pass" },
  { label: "Practised", note: "practised at least once" },
  { label: "Practice time", note: "all your students together" },
  {
    label: "Ready for the test",
    note: "80% readiness or more by the month's end",
  },
  { label: "Theory lessons", note: "finished for the first time" },
  { label: "Road tests passed", note: "each ends a theory chapter" },
  { label: "Passes sold", note: "paid through your school" },
] as const;

const FIGURES_TITLE = "The month in figures";
const FIGURES_LINE = "From your students' practice on DriveRush.";
const MONEY_TITLE = "Money";
const MONEY_LINE =
  "What learners paid for your pass in the month, and what reached you.";
const FIGURES_GRID = "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4";
const MONEY_GRID =
  "grid grid-cols-2 gap-3 *:last:odd:col-span-2 sm:gap-4 lg:grid-cols-3 lg:*:last:odd:col-span-1";
const HEADING =
  "m-0 flex flex-wrap items-center gap-2 font-display text-[22px] leading-tight font-semibold tracking-tight text-ink";

/** A figure's place: the tile's own value line, at its type's height. */
const held = (
  <span className="dr-skeleton block h-[1em] w-16 rounded-lg bg-line" />
);

/** A note's place: its line at its type's height (13px, snug). */
const heldNote = (
  <span className="flex h-[1.375em] items-center">
    <span className="dr-skeleton block h-[0.8em] w-20 rounded-full bg-line" />
  </span>
);

/**
 * The report before it is read (owner, 2026-12-05): what the address and
 * the school already say drawn for real (the school and the month, every
 * figure's label and note, the money for the owner), the numbers and the
 * month's sentence as skeletons. The lists under them come with the
 * report.
 */
export function ReportSkeleton({
  schoolName,
  month,
  thisMonth,
  money,
}: {
  schoolName: string;
  month: string;
  thisMonth: boolean;
  /** The owner and staff see the money. */
  money: boolean;
}) {
  return (
    <SkeletonGroup
      label="Loading the report"
      className="flex flex-col gap-10 sm:gap-12"
    >
      <header className="flex flex-col gap-2">
        <h2 className={HEADING}>
          {schoolName}: {monthLabel(month)}
          {thisMonth ? <Badge variant="amber">so far</Badge> : null}
        </h2>
        {/* The month's sentence (15px, relaxed): three lines on a phone,
            two from a tablet up. */}
        <span
          aria-hidden
          className="grid h-[73.13px] max-w-[65ch] content-center gap-3 sm:h-[48.75px]"
        >
          <Skeleton className="h-3 w-full rounded-full bg-line" />
          <Skeleton className="h-3 w-full rounded-full bg-line sm:w-3/5" />
          <Skeleton className="h-3 w-2/5 rounded-full bg-line sm:hidden" />
        </span>
      </header>
      <Section title={FIGURES_TITLE} description={FIGURES_LINE}>
        <div aria-hidden className={FIGURES_GRID}>
          {FIGURES.map((f) => (
            <StatTile
              key={f.label}
              label={f.label}
              value={held}
              note={f.note}
            />
          ))}
        </div>
      </Section>
      {money ? (
        <Section title={MONEY_TITLE} description={MONEY_LINE}>
          <div aria-hidden className={MONEY_GRID}>
            <StatTile label="Learners paid" value={held} note={heldNote} />
            <StatTile
              label="Paystack's fees"
              value={held}
              note="taken from your share"
            />
            <StatTile
              label="You earned"
              value={held}
              note="your share less the fees, paid to your bank"
            />
          </div>
        </Section>
      ) : null}
    </SkeletonGroup>
  );
}

export function ReportView({
  report: r,
  branchNames,
  studentTo,
}: {
  report: SchoolReport;
  branchNames: ReadonlyMap<string, string>;
  /** Where a learner's name leads (the school's student page). */
  studentTo?: (linkId: string) => string;
}) {
  const where = (id: string) =>
    branchNames.size > 1 ? ` · ${branchNames.get(id) ?? ""}` : "";
  const multiBranch = r.branches.length > 1;
  return (
    <article className="report-print flex flex-col gap-10 sm:gap-12">
      <header className="flex flex-col gap-2">
        <h2 className={HEADING}>
          {r.school_name}: {monthLabel(r.month)}
          {r.this_month ? <Badge variant="amber">so far</Badge> : null}
        </h2>
        <p className="m-0 max-w-[65ch] text-[15px] leading-relaxed text-ink-2">
          {reportSentence(r)}
        </p>
      </header>

      <Section title={FIGURES_TITLE} description={FIGURES_LINE}>
        <div className={FIGURES_GRID}>
          <StatTile
            label="Students"
            value={r.enrolled}
            note="had a pass running in the month"
          />
          <StatTile
            label="New students"
            value={r.joined}
            note="joined by paying your pass"
          />
          <StatTile
            label="Practised"
            value={`${r.active} of ${r.enrolled}`}
            note="practised at least once"
          />
          <StatTile
            label="Practice time"
            value={hoursMinutes(r.minutes)}
            note="all your students together"
          />
          <StatTile
            label="Ready for the test"
            value={r.ready}
            tone={r.ready > 0 ? "good" : "neutral"}
            note="80% readiness or more by the month's end"
          />
          <StatTile
            label="Theory lessons"
            value={r.lessons}
            note="finished for the first time"
          />
          <StatTile
            label="Road tests passed"
            value={r.road_tests}
            note="each ends a theory chapter"
          />
          <StatTile
            label="Passes sold"
            value={r.passes}
            note="paid through your school"
          />
        </div>
      </Section>

      {r.money ? (
        <Section title={MONEY_TITLE} description={MONEY_LINE}>
          <div className={MONEY_GRID}>
            <StatTile
              label="Learners paid"
              value={<Money>{kes(Math.round(r.money.paid_kes))}</Money>}
              note={`for ${plural(r.passes, "pass", "passes")}`}
            />
            <StatTile
              label="Paystack's fees"
              value={<Money>{kes(Math.round(r.money.fees_kes))}</Money>}
              note="taken from your share"
            />
            <StatTile
              label="You earned"
              value={<Money>{kes(Math.round(r.money.earned_kes))}</Money>}
              tone="good"
              note="your share less the fees, paid to your bank"
            />
          </div>
        </Section>
      ) : null}

      <div className="grid gap-x-8 gap-y-10 *:min-w-0 sm:gap-y-12 lg:grid-cols-2">
        <Section
          title="Top learners"
          description="Who gained the most points in the month, then the readiest."
        >
          <List
            empty="Nobody practised this month."
            rows={r.top.map((p) => ({
              key: p.link_id,
              name: p.name,
              line: `${plural(p.points, "point")} · ${p.readiness}% ready · ${hoursMinutes(p.minutes)}${where(p.branch_id)}`,
              to: studentTo?.(p.link_id),
            }))}
          />
        </Section>
        <Section
          title="Who needs help"
          description="Stuck on a level, or under an hour of practice, with a pass still running."
        >
          <List
            empty="Nobody: every student with a pass is practising."
            rows={r.help.map((p) => ({
              key: p.link_id,
              name: p.name,
              line: `${helpLine(p)}${where(p.branch_id)}`,
              to: studentTo?.(p.link_id),
            }))}
          />
        </Section>
      </div>

      {multiBranch ? (
        <Section title="Branch by branch">
          <Table aria-label="Branch by branch">
            <TableHeader>
              <TableRow>
                <TableHead>Branch</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">New</TableHead>
                <TableHead className="text-right">Practised</TableHead>
                <TableHead className="text-right">Time</TableHead>
                <TableHead className="text-right">Ready</TableHead>
                <TableHead className="text-right">Passes</TableHead>
                {r.money ? (
                  <TableHead className="text-right">You earned</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.branches.map((b) => (
                <TableRow key={b.branch_id}>
                  <TableCell className="font-semibold whitespace-nowrap">
                    {b.name}
                  </TableCell>
                  {[b.enrolled, b.joined, b.active].map((n, i) => (
                    <TableCell key={i} className="text-right tabular-nums">
                      {n}
                    </TableCell>
                  ))}
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    {hoursMinutes(b.minutes)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.ready}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.passes}
                  </TableCell>
                  {r.money ? (
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      <Money>{kes(Math.round(b.earned_kes ?? 0))}</Money>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      ) : null}
      <p className="m-0 hidden text-[12px] text-ink-3 print:block">
        Made with DriveRush, driverush.ke.
      </p>
    </article>
  );
}
