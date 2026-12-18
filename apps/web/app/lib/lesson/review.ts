/**
 * What a Review or a Mistakes session asks (the tutor part of the theory
 * course, `reports/Learning and game design.md` section 6). Pure, so it is
 * tested on its own.
 *
 * - **Review**: about 3 minutes, up to 10 questions the learner has met,
 *   weakest skills first: skills due again (a review box's interval passed),
 *   then the lowest boxes. Mixed across lessons: no lesson takes more than
 *   its share (3, or more while few lessons are done), and never two from
 *   the same lesson in a row when it can be helped.
 * - **Mistakes**: every question the learner got wrong (not right first
 *   time, or the answer shown) until it is right first time on two
 *   different days. Oldest first.
 *
 * Only questions still in the course count (`REVIEW_BLOCKS`, from the
 * catalog); a question the learner never met is never asked in a review.
 */
import { roadTestId } from "~/content/theory/course";
import { skillById } from "~/content/theory/skills";
import { isDue } from "~/lib/pelican-progress";

import { BLOCK_TYPES, type BlockName } from "./block-types";
import type { LessonRecord, Mistakes, SkillBoxes } from "./theory-store";

/** A question a review may ask (`review-blocks.gen.ts`). */
export type ReviewBlock = {
  lesson: string;
  block: string;
  type: BlockName | string;
  weight: number;
  hash: string;
  skills: string[];
};

export type ReviewState = {
  lessons: Record<string, LessonRecord>;
  skills: SkillBoxes;
  mistakes: Mistakes;
};

export const REVIEW_SIZE = 10;
/** Fewer than this met: not enough to make a review of yet. */
export const REVIEW_MIN = 3;
const PER_LESSON = 3;

export const reviewKey = (b: { lesson: string; block: string }) =>
  `${b.lesson}/${b.block}`;

/** The questions the learner has answered at least once. */
export function metBlocks(
  index: readonly ReviewBlock[],
  state: Pick<ReviewState, "lessons">,
): ReviewBlock[] {
  return index.filter((b) => state.lessons[b.lesson]?.blocks[b.block]);
}

/** How pressing a question is: lower first (a due skill beats any other). */
function urgency(b: ReviewBlock, skills: SkillBoxes, now: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const id of b.skills) {
    const box = skills[id];
    const score = (box?.box ?? 0) + (isDue(box, now) ? 0 : 10);
    best = Math.min(best, score);
  }
  return Number.isFinite(best) ? best : 20;
}

/** Whether a question's weakest skill is due again. */
export function isBlockDue(
  b: ReviewBlock,
  skills: SkillBoxes,
  now: number,
): boolean {
  return b.skills.some((id) => isDue(skills[id], now));
}

/**
 * Spreads questions so two alike (from one lesson, or with one skill)
 * rarely come in a row.
 */
function interleave(
  items: ReviewBlock[],
  kind: (b: ReviewBlock) => string = (b) => b.lesson,
): ReviewBlock[] {
  const out: ReviewBlock[] = [];
  const left = [...items];
  while (left.length > 0) {
    const previous = out.at(-1);
    const last = previous ? kind(previous) : undefined;
    const at = left.findIndex((b) => kind(b) !== last);
    out.push(...left.splice(at === -1 ? 0 : at, 1));
  }
  return out;
}

/** The questions of a Review session, in the order to ask them. */
export function pickReview(
  index: readonly ReviewBlock[],
  state: ReviewState,
  now: number,
  size = REVIEW_SIZE,
): ReviewBlock[] {
  const met = metBlocks(index, state);
  if (met.length < REVIEW_MIN) return [];
  const ranked = met
    .map((b) => ({ b, u: urgency(b, state.skills, now) }))
    .sort(
      (x, y) =>
        x.u - y.u ||
        lastSeen(x.b, state.skills) - lastSeen(y.b, state.skills) ||
        (reviewKey(x.b) < reviewKey(y.b) ? -1 : 1),
    );
  // Each lesson's fair share of the session (3 at least): with one or two
  // lessons done a review is still full, with many it stays mixed.
  const lessonsMet = new Set(met.map((b) => b.lesson)).size;
  const cap = Math.max(PER_LESSON, Math.ceil(size / lessonsMet));
  const perLesson = new Map<string, number>();
  const chosen: ReviewBlock[] = [];
  for (const { b } of ranked) {
    if (chosen.length >= size) break;
    const n = perLesson.get(b.lesson) ?? 0;
    if (n >= cap) continue;
    perLesson.set(b.lesson, n + 1);
    chosen.push(b);
  }
  return interleave(chosen);
}

/** When the question's skills were last graded (oldest first). */
function lastSeen(b: ReviewBlock, skills: SkillBoxes): number {
  if (b.skills.length === 0) return 0;
  return Math.min(...b.skills.map((id) => skills[id]?.lastAt ?? 0));
}

/** The questions still to put right, oldest mistake first. */
export function pickMistakes(
  index: readonly ReviewBlock[],
  state: Pick<ReviewState, "mistakes">,
  size = REVIEW_SIZE,
): ReviewBlock[] {
  const byKey = new Map(index.map((b) => [reviewKey(b), b]));
  return Object.entries(state.mistakes)
    .filter(([, m]) => !m.cleared)
    .sort(([ka, a], [kb, b]) => a.since - b.since || (ka < kb ? -1 : 1))
    .flatMap(([key]) => {
      const b = byKey.get(key);
      return b ? [b] : [];
    })
    .slice(0, size);
}

/** What the course page shows: questions met, due, and mistakes to fix. */
export function reviewCounts(
  index: readonly ReviewBlock[],
  state: ReviewState,
  now: number,
): { met: number; due: number; mistakes: number } {
  const met = metBlocks(index, state);
  // The due questions the next session will ask (a session takes at most
  // REVIEW_SIZE, a fair share from each lesson), so the card and the
  // session say the same number.
  const session = pickReview(index, state, now);
  return {
    met: met.length,
    due: session.filter((b) => isBlockDue(b, state.skills, now)).length,
    mistakes: pickMistakes(index, state, Number.POSITIVE_INFINITY).length,
  };
}

/** A chapter's road test (the checkpoint): its share right first time to pass. */
export const ROAD_TEST_PASS = 0.8;
export const ROAD_TEST_SIZE = 10;
/** Scenes and labs a road test asks, at the least, when it has them. */
export const MIN_ROAD_TEST_SCENES = 2;

/** A question played on a scene, a lab or a picture: not words alone. */
export function isSceneItem(b: Pick<ReviewBlock, "type">): boolean {
  const type = (BLOCK_TYPES as Record<string, { kind: string } | undefined>)[
    b.type
  ];
  return (
    type?.kind === "custom" ||
    b.type === "BoardLanes" ||
    b.type === "LaneRoutes"
  );
}

/**
 * The questions of a chapter's road test, up to 10, in an order that changes
 * each try (`seed`) but is the same for one try. First its own questions
 * (`roadTestFile`, saved under the road test's id), one skill after another
 * so the test covers the chapter; then, only if there are too few, the
 * lessons' scored questions, as many lessons as possible in turn.
 */
export function pickRoadTest(
  index: readonly ReviewBlock[],
  lessonIds: readonly string[],
  seed: number,
  size = ROAD_TEST_SIZE,
  /**
   * The chapter whose test it is: its own questions are the road test's,
   * and a question a lesson mixes in from another chapter (its skills all
   * taught elsewhere) is left out, so a chapter's test only asks what the
   * chapter teaches.
   */
  chapterId?: string,
): ReviewBlock[] {
  const ownId = chapterId ? roadTestId({ id: chapterId }) : null;
  const own = shuffled(
    index.filter((b) => b.lesson === ownId),
    `${seed}:own`,
  );
  // Round the skills: each skill's next question in turn.
  const bySkill = new Map<string, ReviewBlock[]>();
  for (const b of own) {
    const key = b.skills[0] ?? "";
    bySkill.set(key, [...(bySkill.get(key) ?? []), b]);
  }
  const picked: ReviewBlock[] = [];
  const skillQueues = [...bySkill.values()];
  for (let round = 0; picked.length < size; round += 1) {
    const before = picked.length;
    for (const questions of skillQueues) {
      const q = questions[round];
      if (q && picked.length < size) picked.push(q);
    }
    if (picked.length === before) break;
  }

  // A road test is a boss, not a quiz: at least `MIN_ROAD_TEST_SCENES` of
  // its own scenes and labs, swapped in for its last plain questions.
  let scenes = picked.filter(isSceneItem).length;
  for (const extra of own.filter(
    (b) => isSceneItem(b) && !picked.includes(b),
  )) {
    if (scenes >= MIN_ROAD_TEST_SCENES) break;
    let at = picked.length - 1;
    while (at >= 0 && isSceneItem(picked[at]!)) at -= 1;
    if (at < 0) break;
    picked[at] = extra;
    scenes += 1;
  }

  const ours = (b: ReviewBlock) =>
    !chapterId ||
    b.skills.length === 0 ||
    b.skills.some((id) => skillById(id)?.chapter === chapterId);
  const byLesson = lessonIds.map((id) =>
    shuffled(
      index.filter((b) => b.lesson === id && ours(b)),
      `${seed}:${id}`,
    ),
  );
  for (let round = 0; picked.length < size; round += 1) {
    const before = picked.length;
    for (const questions of byLesson) {
      const q = questions[round];
      if (q && picked.length < size) picked.push(q);
    }
    if (picked.length === before) break;
  }
  return interleave(shuffled(picked, `${seed}:order`), firstSkill);
}

const firstSkill = (b: ReviewBlock) => b.skills[0] ?? b.lesson;

/** How many right first time a pass needs, of `total`. */
export const roadTestNeeds = (total: number) =>
  Math.ceil(total * ROAD_TEST_PASS);

/** A stable shuffle by a text seed. */
function shuffled<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    const j = ((h ^= h >>> 16) >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
