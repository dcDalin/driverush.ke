/**
 * What a school gets out of DriveRush, in figures (owner, 2026-12-03):
 * students joining week by week, the owner's money by month, branches side
 * by side and a month's report
 * (`supabase/schemas/progress/functions/value_reports.sql`). Owners, admins
 * and DriveRush staff read them; money is the owner's and staff's only (the
 * database refuses an admin the money months and leaves the report's and
 * the branches' money empty). Reads throw.
 */
import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

export type EnrolmentWeek = FunctionReturns<"school_enrolment_weeks">[number];
export type RevenueMonth = FunctionReturns<"school_revenue_months">[number];

type CompareColumns = FunctionReturns<"school_branch_compare">[number];

/** One branch beside the others. Money is null for an admin. */
export type BranchCompareRow = Omit<
  CompareColumns,
  "theory_score" | "sold_kes" | "earned_kes"
> & {
  /** Mean theory score of its students who have one. */
  theory_score: number | null;
  sold_kes: number | null;
  earned_kes: number | null;
};

export type ReportPerson = {
  link_id: string;
  name: string;
  branch_id: string;
  minutes: number;
};

export type ReportBranch = {
  branch_id: string;
  name: string;
  enrolled: number;
  joined: number;
  active: number;
  minutes: number;
  ready: number;
  lessons: number;
  passes: number;
  /** Null for an admin. */
  paid_kes: number | null;
  earned_kes: number | null;
};

/** One month of a school (`school_report`). */
export type SchoolReport = {
  /** The month's first day, `YYYY-MM-01`. */
  month: string;
  school_name: string;
  /** The month is still running: "so far". */
  this_month: boolean;
  /** The caller sees the money (owner or staff). */
  money_shown: boolean;
  enrolled: number;
  joined: number;
  active: number;
  minutes: number;
  ready: number;
  lessons: number;
  road_tests: number;
  passes: number;
  money: { paid_kes: number; fees_kes: number; earned_kes: number } | null;
  top: (ReportPerson & { points: number; readiness: number })[];
  help: (ReportPerson & {
    reason: "stuck" | "inactive" | "little";
    stuck_on: string | null;
  })[];
  branches: ReportBranch[];
};

/** New students a week and those who finished or left, oldest week first. */
export async function getEnrolmentWeeks(
  supabase: TypedSupabaseClient,
  schoolId: string,
  {
    branchId = null,
    weeks = 12,
  }: { branchId?: string | null; weeks?: number } = {},
): Promise<EnrolmentWeek[]> {
  return orThrow(
    await supabase.rpc("school_enrolment_weeks", {
      p_school_id: schoolId,
      ...(branchId ? { p_branch_id: branchId } : {}),
      p_weeks: weeks,
    }),
  );
}

/**
 * The owner's passes and money by month, oldest first; `null` for someone
 * who may not see the money (an admin).
 */
export async function getRevenueMonths(
  supabase: TypedSupabaseClient,
  schoolId: string,
  months = 6,
): Promise<RevenueMonth[] | null> {
  const { data, error } = await supabase.rpc("school_revenue_months", {
    p_school_id: schoolId,
    p_months: months,
  });
  if (error) {
    if (error.code === "42501") return null;
    throw error;
  }
  return data;
}

/** The school's branches side by side (current students by default). */
export async function getBranchCompare(
  supabase: TypedSupabaseClient,
  schoolId: string,
  when: "current" | "past" | "all" = "current",
): Promise<BranchCompareRow[]> {
  const rows = orThrow(
    await supabase.rpc("school_branch_compare", {
      p_school_id: schoolId,
      p_when: when,
    }),
  );
  return rows as BranchCompareRow[];
}

/** One month of the school; `month` is `YYYY-MM` or any day in it. */
export async function getSchoolReport(
  supabase: TypedSupabaseClient,
  schoolId: string,
  month: string,
): Promise<SchoolReport> {
  const day = /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : month;
  const data = orThrow(
    await supabase.rpc("school_report", {
      p_school_id: schoolId,
      p_month: day,
    }),
  );
  return data as unknown as SchoolReport;
}
