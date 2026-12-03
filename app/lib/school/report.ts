/**
 * A school's monthly report in words and as a CSV (owner, 2026-12-03: most
 * schools keep no records, so DriveRush keeps them). Pure, so tests walk
 * it; the page is `routes/school/reports.tsx`, the file
 * `routes/school/reports-export.ts`, the figures `school_report`.
 */
import type {
  EnrolmentWeek,
  RevenueMonth,
  SchoolReport,
} from "~/database/schools/reports";
import { kenyaDay } from "~/lib/daily-drive";
import { plural } from "~/lib/progress/format";

import { csvCell } from "./roster-csv";

const MONTH_LONG = new Intl.DateTimeFormat("en-KE", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_SHORT = new Intl.DateTimeFormat("en-KE", {
  month: "short",
  timeZone: "UTC",
});
const DAY_MONTH = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** `YYYY-MM`, the month (in Kenya) a moment falls in. */
export function kenyaMonth(now = Date.now()): string {
  return kenyaDay(now).slice(0, 7);
}

/** "December 2026" for `2026-12` or `2026-12-01`. */
export function monthLabel(month: string): string {
  return MONTH_LONG.format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`));
}

/** The month before `YYYY-MM`. */
export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** The months a report can be read for, newest first: this one and the last 11. */
export function reportMonths(
  now = Date.now(),
  count = 12,
): { value: string; label: string }[] {
  const months: string[] = [kenyaMonth(now)];
  while (months.length < count) months.push(previousMonth(months.at(-1)!));
  return months.map((value) => ({ value, label: monthLabel(value) }));
}

/** `?month=` read safely: a month on the list, else this month. */
export function reportMonth(
  param: string | null | undefined,
  now = Date.now(),
): string {
  const months = reportMonths(now, 24).map((m) => m.value);
  return param && months.includes(param) ? param : months[0]!;
}

/** Minutes as "3 h 20 min", "45 min". */
export function hoursMinutes(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h} h` : `${h} h ${m % 60} min`;
}

/** Why a learner is on "Who needs help", in a line. */
export function helpLine(p: SchoolReport["help"][number]): string {
  switch (p.reason) {
    case "stuck":
      return `Keeps failing ${p.stuck_on ?? "a driving task"}`;
    case "inactive":
      return "Did not practise this month";
    case "little":
      return `Only ${hoursMinutes(p.minutes)} of practice this month`;
  }
}

/** "In November 2026, 8 of your 16 students practised, for 8 h 33 min in all. ..." */
export function reportSentence(r: SchoolReport): string {
  const when = r.this_month
    ? `So far in ${monthLabel(r.month)}`
    : `In ${monthLabel(r.month)}`;
  if (r.enrolled === 0) {
    return `${when}, no student had a pass running with you.`;
  }
  const parts = [
    `${when}, ${r.active} of your ${plural(r.enrolled, "student")} practised, for ${hoursMinutes(r.minutes)} in all.`,
    r.joined > 0
      ? `${plural(r.joined, "new student")} joined.`
      : "No new student joined.",
    r.ready > 0
      ? `${r.ready} ${r.ready === 1 ? "was" : "were"} ready for the test.`
      : "",
  ];
  return parts.filter(Boolean).join(" ");
}

/** Twelve weeks of joined and ended, as the overview's chart draws them. */
export function enrolmentGroups(weeks: EnrolmentWeek[]) {
  return weeks.map((w) => {
    const day = new Date(`${w.week}T00:00:00Z`);
    return {
      key: w.week,
      short: DAY_MONTH.format(day),
      long: `Week of ${DAY_MONTH.format(day)}`,
      values: { joined: w.joined, ended: w.ended },
    };
  });
}

/** Six months of passes and money, as the overview's chart draws them. */
export function revenueGroups(months: RevenueMonth[]) {
  return months.map((m) => {
    const day = new Date(`${m.month}T00:00:00Z`);
    return {
      key: m.month,
      short: MONTH_SHORT.format(day),
      long: MONTH_LONG.format(day),
      values: { paid: m.paid_kes, earned: Math.round(m.earned_kes) },
    };
  });
}

/** Totals over the weeks: who joined, who left, the change. */
export function enrolmentTotals(weeks: EnrolmentWeek[]) {
  const joined = weeks.reduce((n, w) => n + w.joined, 0);
  const ended = weeks.reduce((n, w) => n + w.ended, 0);
  return { joined, ended, change: joined - ended };
}

const BOM = String.fromCharCode(0xfeff);
const row = (...cells: (string | number | boolean | null | undefined)[]) =>
  cells.map(csvCell).join(",");
const money = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : Math.round(n * 100) / 100;

/**
 * The report as a CSV a spreadsheet opens: the month's figures, then branch
 * by branch, the top learners and who needs help. Money only when the
 * report carries it (the owner's).
 */
export function reportCsv(
  r: SchoolReport,
  branchNames: ReadonlyMap<string, string>,
): string {
  const branch = (id: string) => branchNames.get(id) ?? "";
  const lines: string[] = [
    row("Report", r.school_name, monthLabel(r.month)),
    "",
    row("Figure", "Value", "What it means"),
    row("Students enrolled", r.enrolled, "had a pass running in the month"),
    row("New students", r.joined, "joined (paid) in the month"),
    row("Practised", r.active, "practised at least once in the month"),
    row("Minutes practised", r.minutes, "all students together"),
    row(
      "Ready for the test",
      r.ready,
      "80% readiness or more by the month's end",
    ),
    row(
      "Theory lessons finished",
      r.lessons,
      "for the first time, in the month",
    ),
    row("Road tests passed", r.road_tests, "the end of a theory chapter"),
    row("Passes sold", r.passes, "through the school, in the month"),
  ];
  if (r.money) {
    lines.push(
      row("Learners paid (KES)", money(r.money.paid_kes), "for those passes"),
      row(
        "Paystack's fees (KES)",
        money(r.money.fees_kes),
        "paid from your share",
      ),
      row(
        "You earned (KES)",
        money(r.money.earned_kes),
        "your share less the fees",
      ),
    );
  }
  lines.push(
    "",
    row(
      "Branch",
      "Enrolled",
      "New",
      "Practised",
      "Minutes",
      "Ready",
      "Theory lessons",
      "Passes sold",
      ...(r.money ? ["Learners paid (KES)", "You earned (KES)"] : []),
    ),
  );
  for (const b of r.branches) {
    lines.push(
      row(
        b.name,
        b.enrolled,
        b.joined,
        b.active,
        b.minutes,
        b.ready,
        b.lessons,
        b.passes,
        ...(r.money ? [money(b.paid_kes), money(b.earned_kes)] : []),
      ),
    );
  }
  lines.push(
    "",
    row("Top learners", "Branch", "Points gained", "Readiness %", "Minutes"),
  );
  for (const p of r.top) {
    lines.push(
      row(p.name, branch(p.branch_id), p.points, p.readiness, p.minutes),
    );
  }
  lines.push("", row("Who needs help", "Branch", "Why", "Minutes"));
  for (const p of r.help) {
    lines.push(row(p.name, branch(p.branch_id), helpLine(p), p.minutes));
  }
  return `${BOM}${lines.join("\r\n")}\r\n`;
}
