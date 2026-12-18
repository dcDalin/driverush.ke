/**
 * Lessons, loaded one at a time: a lesson's chunk carries only that lesson.
 * The route's `loader` awaits `loadLesson` (so the server has it), and its
 * `clientLoader` does too (so a move from another page shows the lesson
 * whole). Two courses keep lessons: theory (`app/content/theory/`) and the
 * Model Town Board (`app/content/board/`).
 */
import type { LessonModule } from "./lesson-types";

const IMPORTERS = import.meta.glob<LessonModule>([
  "../../content/theory/**/*.mdx",
  "../../content/board/**/*.mdx",
]);

/** Where a course's lesson files live, under `app/content/`. */
export type LessonRoot = "theory" | "board";

const loaded = new Map<string, LessonModule>();

/** A lesson file's key: theory's as `course.ts` names it, others by root. */
const keyOf = (file: string, root: LessonRoot) =>
  root === "theory" ? file : `${root}:${file}`;

/**
 * `file` is as its course names it, relative to `app/content/<root>/`
 * (theory's `course.ts`, the board's `content/board/lessons.ts`).
 */
export async function loadLesson(
  file: string,
  root: LessonRoot = "theory",
): Promise<LessonModule> {
  const key = keyOf(file, root);
  const known = loaded.get(key);
  if (known) return known;
  const importer = IMPORTERS[`../../content/${root}/${file}`];
  if (!importer) throw new Error(`No lesson file at ${root}/${file}`);
  const module = await importer();
  loaded.set(key, module);
  return module;
}

/** The lesson at `file` if its chunk has already arrived. */
export function loadedLesson(
  file: string,
  root: LessonRoot = "theory",
): LessonModule | undefined {
  return loaded.get(keyOf(file, root));
}

type Tracked = Promise<LessonModule> & {
  status?: "fulfilled";
  value?: LessonModule;
};
const promises = new Map<string, Tracked>();

/**
 * The lesson at `file` as a promise for React's `use`: already marked
 * fulfilled when the chunk is here (so nothing suspends on the server or
 * after a move), else the load in flight (so the first page load keeps the
 * server's HTML until the chunk arrives, then hydrates).
 */
export function lessonPromise(
  file: string,
  root: LessonRoot = "theory",
): Promise<LessonModule> {
  const key = keyOf(file, root);
  const cached = promises.get(key);
  if (cached) return cached;
  const known = loaded.get(key);
  const tracked: Tracked = known
    ? Promise.resolve(known)
    : loadLesson(file, root);
  if (known) {
    tracked.status = "fulfilled";
    tracked.value = known;
  } else {
    void tracked.then((module) => {
      tracked.status = "fulfilled";
      tracked.value = module;
    });
  }
  promises.set(key, tracked);
  return tracked;
}
