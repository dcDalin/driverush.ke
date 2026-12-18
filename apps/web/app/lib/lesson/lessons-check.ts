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

import { BOARD_LESSON_FILES } from "~/content/board/lessons";
import { boardSkillById } from "~/content/board/skills";
import { THEORY_COURSE } from "~/content/theory/course";
import { isGlossaryId } from "~/content/theory/glossary";
import { skillById, THEORY_SKILLS } from "~/content/theory/skills";
import { ALL_LEVELS, levelById } from "~/lib/board/curriculum";
import {
  SIGN_PAGES,
  sign3DModelSrc,
  signPageBySlug,
} from "~/lib/road-sign-pages";

import {
  BLOCK_TYPES,
  isBlockName,
  isSelfRated,
  KNOWN_TAGS,
} from "./block-types";
import { boardStillProblem } from "./board-stills";
import {
  CABIN_PARTS,
  cabinPartsOf,
  isCabinPart,
  isCabinShot,
  sharedPins,
  shotForAll,
  unknownCabinParts,
} from "./cabin/parts";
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
import { MAX_TYPED } from "./type-in";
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
/** A `<Match>` fits two columns on a phone with at most this many pairs. */
export const MAX_PAIRS = 6;

/** Where `<MirrorView at>` may put the boda (`custom/mirror-view.tsx`). */
const MIRROR_SPOTS = new Set([
  "behind",
  "right-behind",
  "left-behind",
  "right-blind",
  "left-blind",
]);

/** Parts whose words are an answer (and so may be marked, a little). */
const MARKED_PARTS = new Set(["Option", "Chip", "Spot", "Item", "Step"]);

type Md = { type?: string; value?: string; children?: Md[] };

/** The phrasing inside a node, paragraphs opened. */
function phrasing(node: Md): Md[] {
  return (node.children ?? []).flatMap((c) =>
    c.type === "paragraph" ? phrasing(c) : [c],
  );
}

/** Whether an answer's words are all one `**bold**`. */
function wholeInBold(node: Jsx): boolean {
  const kids = phrasing(node as Md).filter(
    (c) => !(c.type === "text" && !(c.value ?? "").trim()),
  );
  return kids.length === 1 && kids[0]!.type === "strong";
}

/** How many `**bold**` marks a block's own words have (not its parts'). */
function boldInPrompt(node: Jsx): number {
  let n = 0;
  const count = (m: Md) => {
    if (m.type === "strong") n += 1;
    if (
      (m.type === "mdxJsxFlowElement" || m.type === "mdxJsxTextElement") &&
      MARKED_PARTS.has((m as { name?: string }).name ?? "")
    ) {
      return;
    }
    for (const c of m.children ?? []) count(c);
  };
  for (const c of (node as Md).children ?? []) count(c);
  return n;
}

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

/** Every child tag of `node` named `part`. */
function partsNamed(node: Jsx, part: string): Jsx[] {
  const found: Jsx[] = [];
  walk({ children: node.children }, (child) => {
    if (child.name === part) found.push(child);
  });
  return found;
}

const numberAttr = (node: Jsx, name: string): number | null => {
  const value = attrValue(node, name);
  if (typeof value !== "string" || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * The attributes and parts of the swipe, typed-answer, matching, picture,
 * estimate and keep-left blocks, beyond the ones `BLOCK_TYPES` requires.
 */
/**
 * A cabin block names real parts of the car (`app/lib/lesson/cabin/parts.ts`),
 * a real shot, and a find's pins all fit in one picture.
 */
function checkCabinBlock(node: Jsx, name: string): string[] {
  const out: string[] = [];
  const shot = attrValue(node, "shot");
  if (shot !== undefined && (typeof shot !== "string" || !isCabinShot(shot))) {
    out.push(`<${name} shot="${String(shot)}"> is not a cabin shot`);
  }
  if (name === "CabinTour") {
    const signal = attrValue(node, "signal");
    if (signal !== undefined && signal !== "left" && signal !== "right") {
      out.push(
        `<CabinTour signal="${String(signal)}">: signal is left or right`,
      );
    }
    const parts = attrValue(node, "parts");
    const list = typeof parts === "string" ? parts : "";
    for (const id of unknownCabinParts(list)) {
      out.push(`<CabinTour parts>: "${id}" is not a part of the cabin`);
    }
    if (cabinPartsOf(list).length < 2) {
      out.push("<CabinTour> needs at least 2 parts");
    }
    for (const [a, b] of sharedPins(cabinPartsOf(list))) {
      out.push(
        `<CabinTour parts>: ${a.id} and ${b.id} are too close to tap apart`,
      );
    }
    return out;
  }
  const part = attrValue(node, "part");
  const among = attrValue(node, "among");
  const amongList = typeof among === "string" ? among : "";
  if (typeof part !== "string" || !isCabinPart(part)) {
    out.push(`<CabinFind part="${String(part)}"> is not a part of the cabin`);
    return out;
  }
  for (const id of unknownCabinParts(amongList)) {
    out.push(`<CabinFind among>: "${id}" is not a part of the cabin`);
  }
  const pins = [
    CABIN_PARTS[part],
    ...cabinPartsOf(amongList).filter((p) => p.id !== part),
  ];
  if (pins.length < 3) out.push("<CabinFind> needs at least 3 pins");
  for (const [a, b] of sharedPins(pins)) {
    out.push(`<CabinFind>: ${a.id} and ${b.id} are too close to tap apart`);
  }
  if (shot === undefined && !shotForAll(pins)) {
    out.push(
      `<CabinFind id="${String(attrValue(node, "id"))}">: no one shot shows ${pins.map((p) => p.id).join(", ")}`,
    );
  }
  return out;
}

/**
 * The signs a talking block names (`ListenPick`, `NameIt`, `SignSprint`):
 * each must be on our chart and have its voice clip.
 */
function talkingSigns(
  list: unknown,
  tag: string,
  attr: string,
  out: string[],
): string[] {
  const slugs =
    typeof list === "string"
      ? list
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  for (const slug of slugs) {
    const sign = signPageBySlug(slug);
    if (!sign) out.push(`<${tag} ${attr}>: "${slug}" names no sign`);
    else if (!sign.audioSrc) {
      out.push(
        `<${tag} ${attr}>: "${slug}" has no voice (npm run signs:voices)`,
      );
    }
  }
  return slugs;
}

const SIGN_CLASSES = new Set(SIGN_PAGES.map((s) => s.category));

export function checkNewBlock(node: Jsx, name: string): string[] {
  const out: string[] = [];
  if (name === "CabinTour" || name === "CabinFind") {
    out.push(...checkCabinBlock(node, name));
  }
  if (name === "Swipe") {
    const items = partsNamed(node, "Item");
    if (items.length < 2) out.push("<Swipe> needs at least 2 <Item>s");
    for (const item of items) {
      const side = attrValue(item, "side");
      if (side !== "left" && side !== "right") {
        out.push(
          `<Item side="${String(side)}"> in a <Swipe>: side is left or right`,
        );
      }
    }
    const sides = new Set(items.map((i) => attrValue(i, "side")));
    if (items.length >= 2 && sides.size < 2) {
      out.push("<Swipe>: put at least one <Item> on each side");
    }
  }
  if (name === "TypeIn") {
    const answer = attrValue(node, "answer");
    const also = attrValue(node, "also");
    const all = [
      typeof answer === "string" ? answer : "",
      ...(typeof also === "string" ? also.split(",") : []),
    ].map((a) => a.trim());
    if (!all[0]) out.push("<TypeIn answer> is empty");
    for (const a of all) {
      if (a.length > MAX_TYPED) {
        out.push(
          `<TypeIn> answer "${a}" is ${a.length} characters; keep it to ${MAX_TYPED}`,
        );
      }
    }
  }
  if (name === "Match") {
    const pairs = partsNamed(node, "Pair");
    if (pairs.length < 2 || pairs.length > MAX_PAIRS) {
      out.push(
        `<Match> needs 2 to ${MAX_PAIRS} pairs (it has ${pairs.length})`,
      );
    }
    for (const pair of pairs) {
      const left = attrValue(pair, "left");
      const sign = attrValue(pair, "leftSign");
      const right = attrValue(pair, "right");
      if (typeof sign === "string" && !signPageBySlug(sign)) {
        out.push(`<Pair leftSign="${sign}"> names no sign`);
      } else if (typeof left !== "string" && typeof sign !== "string") {
        out.push("<Pair> needs left (words) or leftSign (a sign)");
      }
      if (typeof right !== "string" || right.trim() === "") {
        out.push("<Pair> needs right");
      }
    }
  }
  if (name === "ListenPick") {
    const [heard] = talkingSigns(attrValue(node, "sign"), name, "sign", out);
    const from = talkingSigns(attrValue(node, "from"), name, "from", out);
    if (from.length < 2 || from.length > 3) {
      out.push(
        `<ListenPick from>: two or three other signs (it has ${from.length})`,
      );
    }
    if (heard && from.includes(heard)) {
      out.push(`<ListenPick from> repeats the sign heard, "${heard}"`);
    }
    // A voice cannot tell two signs of one name apart.
    const names = [heard, ...from]
      .map((slug) => (slug ? signPageBySlug(slug)?.name.toLowerCase() : ""))
      .filter(Boolean);
    if (new Set(names).size < names.length) {
      out.push(`<ListenPick>: two of its signs have the same name`);
    }
  }
  if (name === "TurnSign") {
    const slug = attrValue(node, "slug");
    const sign = typeof slug === "string" ? signPageBySlug(slug) : undefined;
    if (!sign) out.push(`<TurnSign slug="${String(slug)}"> names no sign`);
    else if (!sign3DModelSrc(sign)) {
      out.push(`<TurnSign slug="${sign.slug}">: the sign has no 3D model`);
    }
  }
  if (name === "NameIt") {
    const deck = talkingSigns(attrValue(node, "signs"), name, "signs", out);
    if (deck.length < 3 || deck.length > 6) {
      out.push(`<NameIt signs>: three to six signs (it has ${deck.length})`);
    }
    if (new Set(deck).size !== deck.length)
      out.push("<NameIt signs> repeats a sign");
  }
  if (name === "SignSprint") {
    const named = talkingSigns(attrValue(node, "signs"), name, "signs", out);
    const category = attrValue(node, "category");
    if (
      category !== undefined &&
      !SIGN_CLASSES.has(
        String(category) as (typeof SIGN_PAGES)[number]["category"],
      )
    ) {
      out.push(
        `<SignSprint category="${String(category)}"> is no class of sign`,
      );
    }
    const ofClass =
      typeof category === "string"
        ? SIGN_PAGES.filter((s) => s.category === category).length
        : 0;
    if (named.length + ofClass < 4) {
      out.push("<SignSprint> needs at least 4 signs (signs or category)");
    }
    const seconds = attrValue(node, "seconds");
    const secs = Number(seconds);
    if (
      seconds !== undefined &&
      (!Number.isFinite(secs) || secs < 20 || secs > 90)
    ) {
      out.push("<SignSprint seconds> is a number from 20 to 90");
    }
  }
  if (name === "FocusQuiz") {
    const image = attrValue(node, "image");
    if (typeof image === "string" && !image.startsWith("/")) {
      out.push(`<FocusQuiz image="${image}">: a path from the site root`);
    }
    const regions = partsNamed(node, "Region");
    if (regions.length === 0) out.push("<FocusQuiz> needs a <Region>");
    for (const region of regions) {
      const label = attrValue(region, "label");
      if (typeof label !== "string" || label.trim() === "") {
        out.push("<Region> needs a label");
      }
      const [x, y, w, h] = ["x", "y", "w", "h"].map((k) =>
        numberAttr(region, k),
      );
      if (x == null || y == null || w == null || h == null) {
        out.push(`<Region label="${String(label)}"> needs x, y, w and h`);
      } else if (
        x < 0 ||
        y < 0 ||
        w <= 0 ||
        h <= 0 ||
        x + w > 100.01 ||
        y + h > 100.01
      ) {
        out.push(
          `<Region label="${String(label)}"> runs off the picture (percentages, 0 to 100)`,
        );
      }
    }
  }
  if (name === "Estimate") {
    const [min, max, answer, tolerance] = [
      "min",
      "max",
      "answer",
      "tolerance",
    ].map((k) => numberAttr(node, k));
    const step = numberAttr(node, "step") ?? 1;
    if (min == null || max == null || answer == null || tolerance == null) {
      out.push("<Estimate>: min, max, answer and tolerance are numbers");
    } else {
      if (min >= max) out.push("<Estimate>: min is below max");
      if (answer < min || answer > max) {
        out.push(`<Estimate answer={${answer}}> is off its scale`);
      }
      if (tolerance < 0) out.push("<Estimate tolerance> is 0 or more");
      if (step <= 0) out.push("<Estimate step> is more than 0");
    }
  }
  if (name === "KeepLeft") {
    const mode = attrValue(node, "mode");
    if (mode !== undefined && mode !== "watch") {
      out.push(`<KeepLeft mode="${String(mode)}">: the only mode is watch`);
    }
  }
  return out;
}

/**
 * Problems in one lesson's source, each starting with where. `roadTest`:
 * a chapter's road-test questions, held to their own rules.
 */
export function checkLessonSource(
  source: string,
  where: string,
  {
    roadTest = false,
    skillExists = (id: string) => Boolean(skillById(id)),
    skillsFile = "skills.ts",
  }: {
    roadTest?: boolean;
    /** The course's own skills (theory's unless said). */
    skillExists?: (id: string) => boolean;
    skillsFile?: string;
  } = {},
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
    // Emphasis is for a word or two (`docs/lessons.md`, "Type and
    // emphasis"): never a whole answer, at most three marks in a
    // question (a scored block; teaching may mark more).
    if (MARKED_PARTS.has(name) && wholeInBold(node)) {
      say(
        `<${name}> "${textOf(node).trim().slice(0, 40)}" is all in **bold**; mark a word or two, or none`,
      );
    }
    if (
      isBlockName(name) &&
      BLOCK_TYPES[name].scored &&
      boldInPrompt(node) > 3
    ) {
      say(
        `<${name} id="${String(attrValue(node, "id"))}"> marks ${boldInPrompt(node)} things in **bold**; three at most`,
      );
    }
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
    if (name === "BoardLanes" || name === "LaneRoutes") {
      const lanes = Number(attrValue(node, "lanes"));
      const lane = Number(attrValue(node, "lane"));
      if (lanes !== 3 && lanes !== 4) say(`<${name} lanes> must be 3 or 4`);
      else if (!Number.isInteger(lane) || lane < 1 || lane > lanes) {
        say(`<${name} lane="${String(lane)}"> is not a lane of ${lanes}`);
      }
    }
    problems.push(...checkNewBlock(node, name).map((p) => `${where}: ${p}`));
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
      const board = attrValue(node, "board");
      if (typeof sign === "string" && !signPageBySlug(sign)) {
        say(`<Peek sign="${sign}"> names no sign`);
      } else if (typeof line === "string" && !isRoadLine(line)) {
        say(`<Peek line="${line}"> names no line`);
      } else if (typeof scene === "string" && !POSTERS[scene]) {
        say(`<Peek scene="${scene}"> has no stills (npm run scenes:posters)`);
      } else if (typeof board === "string" && boardStillProblem(board)) {
        say(`<Peek board="${board}"> ${boardStillProblem(board)}`);
      } else if (
        typeof sign !== "string" &&
        typeof line !== "string" &&
        typeof scene !== "string" &&
        typeof light !== "string" &&
        typeof board !== "string"
      ) {
        say(
          "<Peek> shows nothing: give it a sign, light, line, scene or board",
        );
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
      if (!skillExists(skill))
        say(`${block.id}: no skill "${skill}" in ${skillsFile}`);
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
  // A route driven a step at a time, each step's why, is the board's.
  if (
    !shaped.blocks.some(
      (b) => b.type === "WorkedExample" || b.type === "RouteWatch",
    )
  ) {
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

/**
 * Words a board lesson never says (owner, 2026-11-21): the real test moves a
 * toy car by hand, so playing the game is never "how the test works".
 */
const GAME_IS_THE_TEST =
  /\b(this|the) (game|app|trainer) is (how|what|like) the (real |ntsa )?test\b|\bjust like the (real |ntsa )?test\b/i;

/** A board block's question: two lines on a small phone, about 80 letters. */
const MAX_BOARD_PROMPT = 80;
const BOARD_BLOCKS = new Set([
  "BoardFind",
  "RoutePlan",
  "RouteWatch",
  "LaneRoutes",
  "BoardLanes",
]);

/**
 * Every problem in the board course's lessons (`content/board/`, owner
 * 2026-12-04): the same rules as theory's, its own skills, every lesson
 * level with a file and every file a level, and two of the board's own.
 */
export function checkBoardLessons(appDir: string): string[] {
  const problems: string[] = [];
  const contentDir = join(appDir, "content", "board");
  const files = mdxFiles(contentDir).map((f) => relative(contentDir, f));
  const listed = new Map(
    Object.entries(BOARD_LESSON_FILES).map(([id, file]) => [file, id]),
  );
  const chapters = [...new Set(files.map((f) => f.split("/")[0] ?? ""))].sort();
  const quality: QualityFile[] = [];
  for (const level of ALL_LEVELS) {
    if (level.kind === "lesson" && !BOARD_LESSON_FILES[level.id]) {
      problems.push(`board course: level ${level.id} has no lesson file`);
    }
  }
  for (const [id, file] of Object.entries(BOARD_LESSON_FILES)) {
    if (levelById(id)?.kind !== "lesson" || levelById(id)?.id !== id) {
      problems.push(
        `board course: ${id} is not a lesson level in curriculum.ts`,
      );
    }
    if (!files.includes(file)) problems.push(`board course: no file ${file}`);
  }
  for (const file of files) {
    if (!listed.has(file)) {
      problems.push(`${file}: not in app/content/board/lessons.ts`);
      continue;
    }
    const source = readFileSync(join(contentDir, file), "utf8");
    const where = `board/${file}`;
    problems.push(
      ...checkLessonSource(source, where, {
        skillExists: (id) => Boolean(boardSkillById(id)),
        skillsFile: "content/board/skills.ts",
      }),
    );
    if (GAME_IS_THE_TEST.test(source)) {
      problems.push(
        `${where}: says the game is how the test works; the real test moves a toy car by hand`,
      );
    }
    try {
      const tree = parseLesson(source);
      // Theory's quality rules hold for the board's lessons too (owner,
      // 2026-12-04: one standard): no giveaway answers, plain citations.
      const chapter = file.split("/")[0] ?? "";
      quality.push({
        file: where,
        chapter,
        chapterIndex: chapters.indexOf(chapter),
        roadTest: false,
        tree,
        source,
      });
      const shaped = shapeLesson(tree, source);
      for (const block of shaped.elements) {
        if (!BOARD_BLOCKS.has(block.name ?? "")) continue;
        const words = textOf(block).trim();
        if (words.length > MAX_BOARD_PROMPT) {
          problems.push(
            `${where}: ${String(attrValue(block, "id"))}'s question is ${words.length} letters; keep a board block's to ${MAX_BOARD_PROMPT} (two lines on a small phone)`,
          );
        }
      }
    } catch {
      // Already said: it does not parse.
    }
  }
  problems.push(...checkCourseQuality(quality, chapters));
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
