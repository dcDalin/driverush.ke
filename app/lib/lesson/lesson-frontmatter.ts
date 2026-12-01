/**
 * A lesson's frontmatter, as `npm run lessons:check` holds it to (Node
 * only: the checker and the tests). Kept apart from `lesson-types.ts` so a
 * lesson page never downloads the validation library to read one line.
 */
import { z } from "zod";

const source = z.union([
  z.object({
    /** A unit of the NTSA Learner Driver Handbook (Light Motor Vehicle, 2016). */
    handbook: z.number().int().min(1).max(21),
    pages: z.string().regex(/^\d+(-\d+)?$/),
  }),
  z.object({ url: z.url(), title: z.string().min(3) }),
]);

export const lessonFrontmatterSchema = z.object({
  /** What the learner can do at the end, in one sentence. */
  objective: z.string().min(10).max(160),
  minutes: z.number().int().min(2).max(10),
  sources: z.array(source).min(1),
  /** Lines the handbook does not settle: taught only once checked. */
  confirm: z.array(z.string()).optional(),
});

export type LessonFrontmatter = z.infer<typeof lessonFrontmatterSchema>;
export type LessonSource = z.infer<typeof source>;
