/**
 * The signed-in learner's own theory lessons as the database counts them
 * (`my_theory_progress`, Gonasi's lesson progress): the weight of each
 * lesson's blocks answered on their words as they are now, of its whole
 * weight, and whether it is finished; and its goes (attempts, owner
 * 2026-12-03): begun, finished, and the finished ones' first, latest, best
 * and mean scores (null until a go with a score is finished). Rows exist
 * once theory is begun.
 */
import { orThrow } from "../result";
import type { TypedSupabaseClient } from "../types";

export type LessonProgressRow = {
  lessonId: string;
  chapterId: string;
  weightDone: number;
  weightTotal: number;
  percent: number;
  score: number | null;
  attempts: number;
  finishedAttempts: number;
  firstScore: number | null;
  lastScore: number | null;
  bestScore: number | null;
  averageScore: number | null;
  done: boolean;
  doneAt: string | null;
};

export async function getMyTheoryProgress(
  supabase: TypedSupabaseClient,
): Promise<LessonProgressRow[]> {
  const rows = orThrow(await supabase.rpc("my_theory_progress"));
  return rows.map((row) => ({
    lessonId: row.level_id,
    chapterId: row.unit_id,
    weightDone: row.completed_weight,
    weightTotal: row.total_weight,
    percent: row.progress_percentage,
    score: row.score,
    attempts: row.attempts,
    finishedAttempts: row.finished_attempts,
    firstScore: row.first_score,
    lastScore: row.last_score,
    bestScore: row.best_score,
    averageScore: row.average_score,
    done: row.is_completed,
    doneAt: row.completed_at,
  }));
}
