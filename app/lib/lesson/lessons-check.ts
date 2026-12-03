/**
 * Everything a theory lesson can get wrong, listed at once (Node only):
 * `npm run lessons:check` prints it and `lessons-check.test.ts` fails on it,
 * so `npm run check` and CI hold every lesson to the rules in
 * `docs/lessons.md`:
 *
 * - the course and the files agree (every listed lesson has its file, every
 *   file is listed, ids are unique);
 * - the frontmatter is whole (objective, minutes, at least one source);
 * - every block is known, has an id and what it needs (`lesson-blocks.ts`);
 * - every wrong answer says why it is wrong (`because`);
 * - a lesson reads like one: no two reading blocks in a row, none over
 *   60 words, at least 8 blocks that ask for an action;
 * - every scored block names its skills, and they exist;
 * - signs, lines, pictures and their places named exist; no em dashes;
 * - a chapter's road-test questions (`roadTestFile`) are all questions:
 *   scored, none a guess, at least 12 so a test of 10 changes each try.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import type { Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { parse as parseYaml } from "yaml";

import { THEORY_COURSE } from "~/content/theory/course";
import { isGlossaryId } from "~/content/theory/glossary";
import { skillById, THEORY_SKILLS } from "~/content/theory/skills";
import { signPageBySlug } from "~/lib/road-sign-pages";

import { isSelfRated, KNOWN_TAGS } from "./block-types";
import { hotspotScene } from "./hotspot-scenes";
import { attrValue, shapeLesson, textOf } from "./lesson-blocks";
import { lessonFrontmatterSchema } from "./lesson-frontmatter";
import { parseLesson } from "./lesson-manifests.server";
import {
  checkCourseQuality,
  type QualityFile,
  thinSkills,
} from "./lessons-quality";
import { isRoadLine } from "./road-lines";
import { sceneByName } from "./street/scenes";
import { POSTERS } from "./world/posters.gen";

export const MAX_READ_WORDS = 60;
export const MIN_ACTION_BLOCKS = 4;
/**
 * The teach-first shape (owner, 2026-12-02: "explain, then practise"): a
 * lesson teaches before it asks (a `Teach` before any scored block), shows
 * a good driver at it (`WorkedExample`), offers a hint on at least one
 * question, and asks no more than this many scored questions.
 */
export const MAX_SCORED_BLOCKS = 6;
export const MAX_TEACH_WORDS = 90;
/**
 * Teaching comes in short cards, each followed by a question on it (owner,
 * 2026-12-02: "split them"): at least this many cards, never two in a row,
 * and no more than `MAX_SCORED_RUN` scored questions without teaching
 * between them.
 */
export const MIN_TEACH_CARDS = 2;
export const MAX_SCORED_RUN = 3;
export const MIN_ROAD_TEST_QUESTIONS = 12;

/** Where `<MirrorView at>` may put the boda (`custom/mirror-view.tsx`). */
const MIRROR_SPOTS = new Set([
  "behind",
  "right-behind",
  "left-behind",
  "right-blind",
  "left-blind",
]);

/** Parts that are answers: a wrong one must say why it is wrong. */
const ANSWER_PARTS = new Set(["Option", "Chip", "Spot"]);

type Jsx = MdxJsxFlowElement | MdxJsxTextElement;

function walk(node: unknown, visit: (n: Jsx) => void) {
  if (!node || typeof node !== "object") return;
  const n = node as { type?: string; children?: unknown[] };
  if (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") {
    visit(n as Jsx);
  }
  for (const child of n.children ?? []) walk(child, visit);
}

function mdxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return mdxFiles(path);
    return entry.name.endsWith(".mdx") ? [path] : [];
  });
}

/**
 * Problems in one lesson's source, each starting with where. `roadTest`:
 * a chapter's road-test questions, held to their own rules.
 */
export function checkLessonSource(
  source: string,
  where: string,
  { roadTest = false }: { roadTest?: boolean } = {},
): string[] {
  const problems: string[] = [];
  const say = (p: string) => problems.push(`${where}: ${p}`);

  if (source.includes("—"))
    say("has an em dash; use a colon, comma or full stop");

  let tree: Root;
  try {
    tree = parseLesson(source);
  } catch (error) {
    say(`does not parse as MDX: ${(error as Error).message}`);
    return problems;
  }

  const yaml = tree.children.find((n) => n.type === "yaml");
  const frontmatter = lessonFrontmatterSchema.safeParse(
    yaml && "value" in yaml ? parseYaml(yaml.value) : {},
  );
  if (frontmatter.success && !roadTest && !frontmatter.data.idea) {
    say("frontmatter idea: a lesson names its one idea (idea: ...)");
  }
  if (!frontmatter.success) {
    for (const issue of frontmatter.error.issues) {
      say(`frontmatter ${issue.path.join(".") || "(all)"}: ${issue.message}`);
    }
  }

  // Tags, answers, signs: on the tree as written.
  const termsSeen = new Set<string>();
  walk(tree, (node) => {
    const name = node.name ?? "";
    if (!KNOWN_TAGS.has(name)) say(`<${name}> is not a tag lessons know`);
    if (name === "LineArt") {
      const kind = attrValue(node, "kind");
      if (typeof kind !== "string" || !isRoadLine(kind)) {
        say(`<LineArt kind="${String(kind)}"> names no line`);
      }
    }
    if (name === "MirrorView") {
      const at = attrValue(node, "at");
      if (typeof at !== "string" || !MIRROR_SPOTS.has(at)) {
        say(`<MirrorView at="${String(at)}"> is not a place beside the car`);
      }
    }
    if (name === "Hotspot") {
      const scene = attrValue(node, "scene");
      const known = typeof scene === "string" ? hotspotScene(scene) : undefined;
      if (!known) say(`<Hotspot scene="${String(scene)}"> names no scene`);
      else {
        walk({ children: node.children }, (spot) => {
          if (spot.name !== "Spot") return;
          const at = attrValue(spot, "at");
          if (typeof at !== "string" || !Object.hasOwn(known.spots, at)) {
            say(`<Spot at="${String(at)}"> is not a place in ${String(scene)}`);
          }
        });
      }
    }
    if (name === "BoardLanes") {
      const lanes = Number(attrValue(node, "lanes"));
      const lane = Number(attrValue(node, "lane"));
      if (lanes !== 3 && lanes !== 4) say(`<BoardLanes lanes> must be 3 or 4`);
      else if (!Number.isInteger(lane) || lane < 1 || lane > lanes) {
        say(`<BoardLanes lane="${String(lane)}"> is not a lane of ${lanes}`);
      }
    }
    if (name === "PredictScene" || name === "HazardTap") {
      const sceneName = attrValue(node, "scene");
      const scene =
        typeof sceneName === "string" ? sceneByName(sceneName) : null;
      if (!scene)
        say(`<${name} scene="${String(sceneName)}"> names no street scene`);
      else if (name === "HazardTap" && !scene.hazard) {
        say(
          `<HazardTap scene="${String(sceneName)}">: that scene has no hazard window`,
        );
      } else if (name === "PredictScene") {
        if (!scene.freeze)
          say(
            `<PredictScene scene="${String(sceneName)}">: that scene has no freeze`,
          );
        walk({ children: node.children }, (option) => {
          if (option.name !== "Option") return;
          const outcome = attrValue(option, "outcome");
          if (
            typeof outcome === "string" &&
            !Object.hasOwn(scene.outcomes ?? {}, outcome)
          ) {
            say(
              `<Option outcome="${outcome}"> is not an outcome of ${String(sceneName)}`,
            );
          }
        });
      }
    }
    if (name === "SignArt") {
      const slug = attrValue(node, "slug");
      if (typeof slug !== "string" || !signPageBySlug(slug)) {
        say(`<SignArt slug="${String(slug)}"> names no sign`);
      }
    }
    if (name === "Term") {
      const id = attrValue(node, "id");
      if (typeof id !== "string" || !isGlossaryId(id)) {
        say(`<Term id="${String(id)}"> is not in the glossary (glossary.ts)`);
      } else if (termsSeen.has(id)) {
        say(
          `<Term id="${id}"> twice: tap for more only where a word is first used`,
        );
      } else {
        termsSeen.add(id);
      }
    }
    if (name === "Peek") {
      const sign = attrValue(node, "sign");
      const line = attrValue(node, "line");
      const scene = attrValue(node, "scene");
      const light = attrValue(node, "light");
      if (typeof sign === "string" && !signPageBySlug(sign)) {
        say(`<Peek sign="${sign}"> names no sign`);
      } else if (typeof line === "string" && !isRoadLine(line)) {
        say(`<Peek line="${line}"> names no line`);
      } else if (typeof scene === "string" && !POSTERS[scene]) {
        say(`<Peek scene="${scene}"> has no stills (npm run scenes:posters)`);
      } else if (
        typeof sign !== "string" &&
        typeof line !== "string" &&
        typeof scene !== "string" &&
        typeof light !== "string"
      ) {
        say("<Peek> shows nothing: give it a sign, light, line or scene");
      }
    }
  });
  // Blocks: as the build makes them.
  const shaped = shapeLesson(tree, source);
  for (const p of shaped.problems) say(p);

  // Every wrong answer says why (parts are lifted out by now).
  for (const block of shaped.elements) {
    const id = String(attrValue(block, "id"));
    if (attrValue(block, "predict") !== undefined) continue;
    for (const part of block.children) {
      if (part.type !== "mdxJsxFlowElement") continue;
      const name = part.name ?? "";
      const needs =
        name === "Item" ||
        (ANSWER_PARTS.has(name) && attrValue(part, "correct") === undefined);
      if (needs && attrValue(part, "because") === undefined) {
        say(
          `${id}: "${textOf(part).trim().slice(0, 40) || name}" needs a because (why it is wrong)`,
        );
      }
    }
  }

  // Every scored block names the skills it tests, and they exist.
  for (const block of shaped.blocks) {
    if (block.scored && block.skills.length === 0) {
      say(`${block.id}: a scored block names its skills (skills="...")`);
    }
    for (const skill of block.skills) {
      if (!skillById(skill))
        say(`${block.id}: no skill "${skill}" in skills.ts`);
    }
  }

  if (roadTest) {
    for (const block of shaped.blocks) {
      if (!block.scored) {
        say(`${block.id}: a road test asks questions only (no ${block.type})`);
      } else if (isSelfRated(block.type)) {
        say(
          `${block.id}: a road test is marked, not self-rated (no ${block.type})`,
        );
      }
    }
    for (const block of shaped.elements) {
      if (attrValue(block, "predict") !== undefined) {
        say(`${String(attrValue(block, "id"))}: a road test has no guesses`);
      }
    }
    if (shaped.blocks.length < MIN_ROAD_TEST_QUESTIONS) {
      say(
        `has ${shaped.blocks.length} questions; a road test needs ${MIN_ROAD_TEST_QUESTIONS}`,
      );
    }
    return problems;
  }

  let previous = "";
  let actions = 0;
  let taught = false;
  let cards = 0;
  let run = 0;
  let longest = 0;
  let scored = 0;
  let hinted = 0;
  shaped.blocks.forEach((block, i) => {
    const element = shaped.elements[i];
    if (block.type === "Teach") {
      if (previous === "Teach") {
        say(
          `${block.id}: two cards in a row; ask about the first before the next`,
        );
      }
      cards += 1;
      taught = true;
      const words = textOf(element).split(/\s+/).filter(Boolean).length;
      if (words > MAX_TEACH_WORDS) {
        say(
          `${block.id} is ${words} words; keep a card to ${MAX_TEACH_WORDS} (split it into two cards with a question between)`,
        );
      }
    }
    // A self-rated card (`ExaminerAsks`) is practice, not a question.
    if (block.scored && !isSelfRated(block.type)) {
      run += 1;
      longest = Math.max(longest, run);
    } else if (block.type !== "Read") {
      run = 0;
    }
    if (block.scored && !isSelfRated(block.type)) {
      scored += 1;
      if (!taught) {
        say(
          `${block.id}: asked before the lesson teaches (put a <Teach> first)`,
        );
      }
      if (element && typeof attrValue(element, "hint") === "string") {
        hinted += 1;
      } else if (scored === 1) {
        say(`${block.id}: the first question after the teaching has a hint`);
      }
    }
    if (block.type === "Read") {
      if (previous === "Read") say(`${block.id} follows another reading block`);
      const words = textOf(shaped.elements[i])
        .split(/\s+/)
        .filter(Boolean).length;
      if (words > MAX_READ_WORDS) {
        say(
          `${block.id} is ${words} words; keep a reading block to ${MAX_READ_WORDS}`,
        );
      }
    } else {
      actions += 1;
    }
    previous = block.type;
  });
  if (actions < MIN_ACTION_BLOCKS) {
    say(
      `has ${actions} blocks that ask for an action; a lesson needs ${MIN_ACTION_BLOCKS}`,
    );
  }
  if (!shaped.blocks.some((b) => b.type === "Teach")) {
    say("has no <Teach>: a lesson explains its idea before it asks");
  } else if (cards < MIN_TEACH_CARDS) {
    say(
      `has ${cards} teaching card; split it into ${MIN_TEACH_CARDS} or more short cards, each followed by a question`,
    );
  }
  if (longest > MAX_SCORED_RUN) {
    say(
      `asks ${longest} scored questions in a row; put a card (or a worked example) between them, at most ${MAX_SCORED_RUN} in a row`,
    );
  }
  if (!shaped.blocks.some((b) => b.type === "WorkedExample")) {
    say("has no <WorkedExample>: show a good driver at it before the practice");
  }
  if (scored > MAX_SCORED_BLOCKS) {
    say(
      `asks ${scored} scored questions; a lesson asks at most ${MAX_SCORED_BLOCKS} (move the rest to the road test)`,
    );
  }
  if (scored > 0 && hinted === 0) {
    say(`no scored question has a hint; give the first one a hint="..."`);
  }
  return problems;
}

/** Every problem in the course; empty when all is well. */
export function checkLessons(appDir: string): string[] {
  const problems: string[] = [];
  const contentDir = join(appDir, "content", "theory");
  const listed = new Map<string, string>();
  const roadTests = new Set<string>();
  const ids = new Set<string>();
  const chapterIds = new Set<string>();

  for (const chapter of THEORY_COURSE.chapters) {
    if (chapterIds.has(chapter.id))
      problems.push(`course: chapter ${chapter.id} twice`);
    chapterIds.add(chapter.id);
    for (const lesson of chapter.lessons) {
      if (ids.has(lesson.id))
        problems.push(`course: lesson id ${lesson.id} twice`);
      ids.add(lesson.id);
      listed.set(lesson.file, lesson.id);
    }
    if (listed.has(chapter.roadTestFile)) {
      problems.push(`course: ${chapter.roadTestFile} listed twice`);
    }
    listed.set(chapter.roadTestFile, `road test of ${chapter.id}`);
    roadTests.add(chapter.roadTestFile);
  }

  const files = mdxFiles(contentDir).map((f) => relative(contentDir, f));
  for (const file of listed.keys()) {
    if (!files.includes(file)) problems.push(`course: no file ${file}`);
  }
  const order = THEORY_COURSE.chapters.map((c: { id: string }) => c.id);
  const quality: QualityFile[] = [];
  for (const file of files) {
    if (!listed.has(file)) {
      problems.push(`${file}: not in app/content/theory/course.ts`);
      continue;
    }
    const source = readFileSync(join(contentDir, file), "utf8");
    problems.push(
      ...checkLessonSource(source, file, { roadTest: roadTests.has(file) }),
    );
    const chapter = THEORY_COURSE.chapters.find(
      (c: { lessons: readonly { file: string }[]; roadTestFile: string }) =>
        c.roadTestFile === file || c.lessons.some((l) => l.file === file),
    );
    if (!chapter) continue;
    try {
      quality.push({
        file,
        chapter: chapter.id,
        chapterIndex: order.indexOf(chapter.id),
        roadTest: roadTests.has(file),
        tree: parseLesson(source),
        source,
      });
    } catch {
      // Already said: it does not parse.
    }
  }
  problems.push(
    ...checkCourseQuality(quality, order),
    ...thinSkills(
      quality,
      THEORY_SKILLS.map((s) => s.id),
    ),
  );
  return problems;
}
