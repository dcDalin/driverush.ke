/**
 * A school's roster as a CSV file for a spreadsheet: one row a student,
 * with their practice figures. A cell a spreadsheet would run as a formula
 * (starting `=`, `+`, `-`, `@`, a tab or a return) is written as text, so a
 * learner's name can never run on the school's computer.
 */
import type { RosterRow } from "~/database/schools/progress";

const HEADER = [
  "Name",
  "Email",
  "Branch",
  "Joined",
  "How they joined",
  "Added by",
  "Pass ends",
  "Pass",
  "Readiness %",
  "Ready for the test",
  "Levels done",
  "Levels in the course",
  "Minutes practised",
  "Days practised",
  "Streak (days)",
  "Last practised",
  "Stuck on",
  "Best mock test",
  "Signs mastered",
  "NTSA test date",
  "NTSA test result",
];

/** One cell, quoted when it must be, never a formula. */
export function csvCell(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined) return "";
  let text =
    typeof value === "boolean" ? (value ? "yes" : "no") : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A byte order mark, so Excel reads names with accents right. */
const BOM = String.fromCharCode(0xfeff);

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

export function rosterCsv(
  rows: RosterRow[],
  branchNames: ReadonlyMap<string, string>,
): string {
  const lines = [HEADER.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.full_name,
        r.email,
        branchNames.get(r.branch_id) ?? "",
        day(r.joined_at),
        r.source === "school_code"
          ? (r.school_enrolled_at
              ? "on their own, then enrolled"
              : "on their own") +
            // They left the branch on /pass (owner, 2026-12-05).
            (r.branch_choice === "assigned" ? ", branch not picked" : "")
          : r.source === "bulk"
            ? "invited with a class"
            : "invited",
        r.added_by_name,
        day(r.pass_ends_at),
        r.pass_running ? "running" : "ended",
        r.readiness,
        r.ready,
        r.levels_done,
        r.levels_total,
        Math.round(r.total_seconds / 60),
        r.practice_days,
        r.streak_days,
        day(r.last_active_at),
        r.stuck_level_title,
        r.mock_best_total
          ? `${r.mock_best_clean ?? 0} of ${r.mock_best_total}`
          : "",
        r.signs_mastered,
        r.test_date,
        r.test_result,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${BOM}${lines.join("\r\n")}\r\n`;
}
