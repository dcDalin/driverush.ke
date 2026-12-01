/**
 * Theory lessons, loaded one at a time: a lesson's chunk carries only that
 * lesson. The route's `loader` awaits `loadLesson` (so the server has it),
 * and its `clientLoader` does too (so a move from another page shows the
 * lesson whole).
 */
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import type { LessonModule } from "./lesson-types";

const IMPORTERS = import.meta.glob<LessonModule>(
  "../../content/theory/**/*.mdx",
);

const PREFIX = "../../content/theory/";
const loaded = new Map<string, LessonModule>();

/** `file` is as `course.ts` names it, relative to `app/content/theory/`. */
export async function loadLesson(file: string): Promise<LessonModule> {
  const known = loaded.get(file);
  if (known) return known;
  const importer = IMPORTERS[`${PREFIX}${file}`];
  if (!importer) throw new Error(`No lesson file at ${file}`);
  const module = await importer();
  loaded.set(file, module);
  return module;
}

/**
 * Fetches a lesson's chunk ahead of the tap that opens it (the next stop
 * on the road, a stop under the finger), so the lesson opens at once. Not
 * on a phone saving data or on 2G (`linkPrefetch`), and never an error: a
 * chunk that does not come now is asked for again when the lesson opens.
 */
export function warmLesson(file: string): void {
  if (loaded.has(file) || linkPrefetch() === "none") return;
  void loadLesson(file).catch(() => {});
}

/** The lesson at `file` if its chunk has already arrived. */
export function loadedLesson(file: string): LessonModule | undefined {
  return loaded.get(file);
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
export function lessonPromise(file: string): Promise<LessonModule> {
  const cached = promises.get(file);
  if (cached) return cached;
  const known = loaded.get(file);
  const tracked: Tracked = known ? Promise.resolve(known) : loadLesson(file);
  if (known) {
    tracked.status = "fulfilled";
    tracked.value = known;
  } else {
    void tracked.then((module) => {
      tracked.status = "fulfilled";
      tracked.value = module;
    });
  }
  promises.set(file, tracked);
  return tracked;
}
