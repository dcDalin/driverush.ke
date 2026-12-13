/**
 * What a school sees of its students' practice (owner, 2026-11-30), read from
 * the progress tables (`supabase/schemas/progress/functions/school_progress_reads.sql`):
 * a page of the roster (searched, filtered, sorted), one student in full,
 * and the class at a glance. Board figures are the school's own track; signs
 * and the NTSA test the learner's own. Reads throw; a student outside the
 * caller's branches is `null` (not found).
 */
import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

export const ROSTER_PAGE_SIZE = 25;
export const ROSTER_FILTERS = [
  "all",
  "inactive",
  "stuck",
  "ready",
  "ending",
  "ended",
  "self_joined",
  "invited",
] as const;
export const ROSTER_SORTS = ["recent", "readiness", "name", "time"] as const;
export type RosterFilter = (typeof ROSTER_FILTERS)[number];
export type RosterSort = (typeof ROSTER_SORTS)[number];

/** Columns the database may leave empty (generated types say they never are). */
type MaybeEmpty =
  | "full_name"
  | "joined_at"
  | "pass_ends_at"
  | "next_level_title"
  | "stuck_level_title"
  | "last_active_at"
  | "mock_best_clean"
  | "mock_best_total"
  | "test_date"
  | "test_result"
  | "added_by_name"
  | "school_enrolled_at"
  | "branch_choice";

type RosterColumns = Omit<
  FunctionReturns<"school_roster">[number],
  "total_count"
>;

export type RosterRow = Omit<RosterColumns, MaybeEmpty> & {
  [K in MaybeEmpty]: RosterColumns[K] | null;
};

export type RosterQuery = {
  branchId?: string | null;
  search?: string;
  filter?: RosterFilter;
  sort?: RosterSort;
  page?: number;
  /** Current students (the default) or past ones (`private.link_is_current`). */
  when?: "current" | "past";
  /** Rows per page; the CSV asks for everything in a few pages. */
  pageSize?: number;
};

/** One page of a school's students, with how many matched in all. */
export async function listSchoolRoster(
  supabase: TypedSupabaseClient,
  schoolId: string,
  {
    branchId = null,
    search = "",
    filter = "all",
    sort = "recent",
    page = 1,
    when = "current",
    pageSize = ROSTER_PAGE_SIZE,
  }: RosterQuery = {},
) {
  const rows = orThrow(
    await supabase.rpc("school_roster", {
      p_school_id: schoolId,
      ...(branchId ? { p_branch_id: branchId } : {}),
      p_search: search,
      p_filter: filter,
      p_sort: sort,
      p_limit: pageSize,
      p_offset: (page - 1) * pageSize,
      p_when: when,
    }),
  );
  const total = Number(rows[0]?.total_count ?? 0);
  return {
    students: rows.map(({ total_count: _, ...row }) => row as RosterRow),
    total,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export type LevelStatus = "done" | "started" | "todo";

export type DetailLevel = {
  id: string;
  n: number;
  kind: string;
  title: string;
  status: LevelStatus;
  stars: number | null;
  score: number | null;
  attempts: number;
  seconds: number;
  done_at: string | null;
  before_joining: boolean | null;
  updated: boolean;
};

export type TrackDetail = {
  units: { id: string; title: string; levels: DetailLevel[] }[];
  weakest: {
    challenge_id: string;
    title: string;
    attempts: number;
    passes: number;
    stars: number;
    fails: number;
    fails_since_pass: number;
  }[];
  faults: { rule: string; count: number; serious: number }[];
  mocks: { at: string; clean: number; total: number; passed: boolean }[];
  signs: { category: string; total: number; mastered: number }[];
  days: { day: string; minutes: number }[];
  /** Theory, from the learner's own track (`private.theory_detail`). */
  theory?: TheoryDetail;
};

export type TheoryLessonStatus = "done" | "started" | "todo";

export type TheoryDetail = {
  chapters: {
    id: string;
    title: string;
    lessons: {
      id: string;
      title: string;
      status: TheoryLessonStatus;
      done_at: string | null;
      score: number | null;
      /** Goes at it (owner, 2026-12-03); absent from an older read. */
      attempts?: number;
      finished_attempts?: number;
      /** The finished goes' best, mean and first scores. */
      best_score?: number | null;
      average_score?: number | null;
      first_score?: number | null;
    }[];
    /** The chapter's road test, if it has one. */
    road_test?: { passed: boolean; passed_at: string | null } | null;
  }[];
  weak_skills: {
    id: string;
    title: string;
    box: number;
    answers: number;
    right_first: number;
  }[];
};

export type ProgressFigures = {
  levels_done: number;
  levels_total: number;
  readiness: number;
  ready: boolean;
  next_level_title: string | null;
  stuck_level_title: string | null;
  stuck_since: string | null;
  signs_mastered: number;
  streak_days: number;
  best_streak: number;
  practice_days: number;
  last_active_at: string | null;
  total_seconds: number;
  attempts: number;
  mock_count: number;
  mock_best_clean: number | null;
  mock_best_total: number | null;
  test_date: string | null;
  test_result: "passed" | "failed" | "not_yet" | null;
  /** Theory, from the own track (absent from an older read). */
  theory_done?: number;
  theory_total?: number;
  theory_score?: number | null;
  skills_strong?: number;
  skills_total?: number;
  road_tests_passed?: number;
  road_tests_total?: number;
  /**
   * Practice on the trainers, from the own track (owner, 2026-12-13):
   * signs graded and time on the sign trainers, theory drill questions
   * answered and time in the drill. Absent from an older read.
   */
  signs_graded?: number;
  sign_seconds?: number;
  drill_answered?: number;
  drill_seconds?: number;
};

export type StudentDetail = TrackDetail & {
  student: {
    link_id: string;
    email: string;
    full_name: string | null;
    branch_id: string;
    branch_name: string;
    joined_at: string | null;
    pass_ends_at: string | null;
    pass_running: boolean;
    /** How they came (owner, 2026-11-30), and who enrolled them. */
    source: "invite" | "bulk" | "school_code";
    added_by_name: string | null;
    /**
     * A learner who joined by themselves whom the school has since enrolled
     * as its own (owner, 2026-12-05): no self-enrolment fee from then on.
     */
    school_enrolled_at: string | null;
    school_enrolled_by_name: string | null;
    /**
     * A learner who joined by themselves (owner, 2026-12-05): picked their
     * branch on /pass, or left it and was assigned the school's first.
     * Null once the school moved them, and for everyone it brought.
     */
    branch_choice: "picked" | "assigned" | null;
  };
  summary: ProgressFigures;
};

function isNotFound(error: { code?: string; message?: string }) {
  return error.code === "P0002" || error.message === "not_found";
}

/** One student's progress in full, or null when not the caller's to see. */
export async function getStudentDetail(
  supabase: TypedSupabaseClient,
  schoolId: string,
  linkId: string,
): Promise<StudentDetail | null> {
  const { data, error } = await supabase.rpc("school_student_detail", {
    p_school_id: schoolId,
    p_link_id: linkId,
  });
  if (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
  return data as unknown as StudentDetail;
}

export type ClassAlert = {
  kind: "stuck" | "inactive" | "ending" | "ready";
  link_id: string;
  name: string;
  detail: string | null;
  at: string | null;
};

export type ClassOverview = {
  enrolled: number;
  ended: number;
  practised_week: number;
  practised_last_week: number;
  minutes_week: number;
  minutes_last_week: number;
  avg_readiness: number;
  ready: number;
  stuck: number;
  inactive: number;
  ending: number;
  branches: {
    branch_id: string;
    name: string;
    students: number;
    avg_readiness: number;
    practised_week: number;
  }[];
  stuck_levels: { title: string; count: number }[];
  mistakes: { rule: string; count: number; students: number }[];
  weeks: { week: string; minutes: number; learners: number }[];
  alerts: ClassAlert[];
};

/** The class at a glance, for the overview. */
export async function getClassOverview(
  supabase: TypedSupabaseClient,
  schoolId: string,
  branchId?: string | null,
): Promise<ClassOverview> {
  const data = orThrow(
    await supabase.rpc("school_class_overview", {
      p_school_id: schoolId,
      ...(branchId ? { p_branch_id: branchId } : {}),
    }),
  );
  return data as unknown as ClassOverview;
}
