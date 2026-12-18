/**
 * Theory across a school's class (owner, 2026-12-03), from the learners'
 * own tracks (`supabase/schemas/progress/functions/school_progress_reads.sql`):
 * every lesson of the course in course order (begun, finished, mean best
 * and first scores, goes to finish, its hardest blocks), and one lesson
 * block by block. Current students only, all branches or one. Owners,
 * admins and DriveRush staff (the console) read them; reads throw.
 */
import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

/** A block the class finds hardest: the lowest mean first score among 2 or more. */
export type HardBlock = {
  block_id: string;
  avg_first_score: number;
  /** Learners who answered it. */
  answers: number;
};

type OverviewColumns = FunctionReturns<"school_theory_overview">[number];

/** One lesson across the class. Averages are null until someone counts. */
export type TheoryOverviewRow = Omit<
  OverviewColumns,
  "avg_best_score" | "avg_attempts" | "avg_first_score" | "hardest"
> & {
  /** Mean best score of those who finished it. */
  avg_best_score: number | null;
  /** Mean goes it took those who finished it (one decimal). */
  avg_attempts: number | null;
  /** Mean score of the first finished go. */
  avg_first_score: number | null;
  hardest: HardBlock[];
};

type LessonColumns = FunctionReturns<"school_theory_lesson">[number];

/** One scored block of a lesson across the class. */
export type TheoryLessonBlockRow = Omit<
  LessonColumns,
  "avg_first_score" | "avg_best_score" | "avg_tries"
> & {
  avg_first_score: number | null;
  avg_best_score: number | null;
  /** Mean tries an answer (one decimal). */
  avg_tries: number | null;
};

/** Every theory lesson across the class, in course order. */
export async function schoolTheoryOverview(
  supabase: TypedSupabaseClient,
  schoolId: string,
  branchId?: string | null,
): Promise<TheoryOverviewRow[]> {
  const rows = orThrow(
    await supabase.rpc("school_theory_overview", {
      p_school_id: schoolId,
      ...(branchId ? { p_branch_id: branchId } : {}),
    }),
  );
  return rows.map((row) => ({
    ...row,
    hardest: (row.hardest ?? []) as unknown as HardBlock[],
  }));
}

/** One theory lesson across the class, its scored blocks in order. */
export async function schoolTheoryLesson(
  supabase: TypedSupabaseClient,
  schoolId: string,
  levelId: string,
  branchId?: string | null,
): Promise<TheoryLessonBlockRow[]> {
  return orThrow(
    await supabase.rpc("school_theory_lesson", {
      p_school_id: schoolId,
      p_level_id: levelId,
      ...(branchId ? { p_branch_id: branchId } : {}),
    }),
  );
}
