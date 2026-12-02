/**
 * Course-wide rules for the theory lessons, on top of each file's own
 * (`lessons-check.ts`): the habits the 2026-12-02 game-design QA found,
 * held so they never come back.
 *
 * - Give-aways: in a chapter, the right answer of a Choice is the longest
 *   option in no more than a third of them; true-or-false answers are not
 *   nearly all one way; a pick-several has at least two wrong options.
 * - Order: no question tests a skill of a later chapter (Review and
 *   readiness would count something the learner has not met).
 * - Spacing: every skill is asked at least `MIN_SKILL_ITEMS` times, so
 *   review can vary it.
 * - Mixing: off by default (`MIN_MIX_ITEMS` 0): a lesson stays on its one
 *   idea, and Review and road tests mix the chapters.
 * - Reasons, not authority: the words a learner reads never lean on "the
 *   handbook says"; the citation lives in `why`. A test tip may name it.
 */
import type { Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";

import { skillById } from "~/content/theory/skills";

import { attrValue, textOf } from "./lesson-blocks";

type Jsx = MdxJsxFlowElement | MdxJsxTextElement;

export const MIN_SKILL_ITEMS = 3;
export const MIN_MIX_ITEMS = 0;
/** At most this share of a chapter's Choices may have the longest option right. */
export const MAX_LONGEST_RIGHT = 1 / 3;
/** True-or-false answers in a chapter: the share that is "true", kept inside. */
export const TRUE_SHARE: readonly [number, number] = [0.3, 0.7];

export type QualityFile = {
  file: string;
  /** The chapter's id, and its place in the course (0 first). */
  chapter: string;
  chapterIndex: number;
  roadTest: boolean;
  tree: Root;
  source: string;
};

const EXPLORING = new Set(["explore", "conditions", "driver", "watch"]);

function walk(node: unknown, visit: (n: Jsx) => void) {
  if (!node || typeof node !== "object") return;
  const n = node as { type?: string; children?: unknown[] };
  if (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") {
    visit(n as Jsx);
  }
  for (const child of n.children ?? []) walk(child, visit);
}

function isScoredQuestion(node: Jsx): boolean {
  if (attrValue(node, "predict") !== undefined) return false;
  const mode = attrValue(node, "mode");
  if (typeof mode === "string" && EXPLORING.has(mode)) return false;
  return attrValue(node, "skills") !== undefined;
}

function skillsOf(node: Jsx): string[] {
  const value = attrValue(node, "skills");
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}

/** Visible words that lean on the handbook's authority instead of a reason. */
const AUTHORITY =
  /\b(?:the )?handbook (?:says|asks|suggests|tells|lists|recommends|wants|calls)\b/i;

export function checkCourseQuality(
  files: readonly QualityFile[],
  chapterOrder: readonly string[],
): string[] {
  const problems: string[] = [];
  const byChapter = new Map<
    string,
    { longest: string[]; choices: number; trues: number; tfs: number }
  >();

  for (const f of files) {
    const say = (p: string) => problems.push(`${f.file}: ${p}`);
    const tally = byChapter.get(f.chapter) ?? {
      longest: [],
      choices: 0,
      trues: 0,
      tfs: 0,
    };
    byChapter.set(f.chapter, tally);
    let mixed = 0;

    walk(f.tree, (node) => {
      if (!isScoredQuestion(node)) return;
      const id = String(attrValue(node, "id") ?? "?");
      const skills = skillsOf(node);
      for (const s of skills) {
        const skill = skillById(s);
        if (!skill) continue;
        const at = chapterOrder.indexOf(skill.chapter);
        if (at > f.chapterIndex) {
          say(
            `${id}: tests "${s}", which chapter ${at + 1} teaches; retag it or move the question`,
          );
        }
      }
      if (
        skills.some((s) => {
          const skill = skillById(s);
          return skill && chapterOrder.indexOf(skill.chapter) < f.chapterIndex;
        })
      ) {
        mixed += 1;
      }

      if (node.name === "Choice") {
        const options: Jsx[] = [];
        walk({ children: node.children }, (o) => {
          if (o.name === "Option") options.push(o);
        });
        const right = options.filter((o) => attrValue(o, "correct") === true);
        const wrong = options.length - right.length;
        if (right.length > 1 && wrong < 2) {
          say(
            `${id}: a pick-several with ${wrong} wrong option(s); give it at least two, so it is not "tick everything but the joke"`,
          );
        }
        if (right.length === 1 && options.length >= 3) {
          tally.choices += 1;
          const len = (o: Jsx) => textOf(o).trim().length;
          const mine = len(right[0]!);
          if (options.every((o) => o === right[0] || len(o) < mine)) {
            tally.longest.push(id);
          }
        }
      }
      if (node.name === "TrueFalse") {
        tally.tfs += 1;
        if (attrValue(node, "answer") === "true") tally.trues += 1;
      }
    });

    // Mixing lives in Review and road tests now (teach-first, 2026-12-02):
    // a lesson stays on its one idea. `MIN_MIX_ITEMS` is 0.
    if (!f.roadTest && f.chapterIndex > 0 && mixed < MIN_MIX_ITEMS) {
      say(
        `asks ${mixed} question(s) on earlier chapters' skills; a lesson mixes in at least ${MIN_MIX_ITEMS}`,
      );
    }

    // The words a learner reads, without the frontmatter and the `why`s.
    const visible = f.source
      .replace(/^---[\s\S]*?\n---\n/, "")
      .replace(/\bwhy="[^"]*"/g, "");
    for (const line of visible.split("\n")) {
      if (/test tip/i.test(line)) continue;
      const hit = AUTHORITY.exec(line);
      if (hit) {
        say(
          `"${hit[0]}": give the reason the rule exists; keep the citation in why`,
        );
      }
    }
  }

  for (const [chapter, t] of byChapter) {
    if (t.choices >= 6 && t.longest.length / t.choices > MAX_LONGEST_RIGHT) {
      problems.push(
        `chapter ${chapter}: the right answer is the longest option in ${t.longest.length} of ${t.choices} Choices (at most a third): ${t.longest.join(", ")}`,
      );
    }
    if (t.tfs >= 5) {
      const share = t.trues / t.tfs;
      if (share < TRUE_SHARE[0] || share > TRUE_SHARE[1]) {
        problems.push(
          `chapter ${chapter}: ${t.trues} of ${t.tfs} true-or-false answers are "true"; keep it between ${Math.round(TRUE_SHARE[0] * 100)}% and ${Math.round(TRUE_SHARE[1] * 100)}%`,
        );
      }
    }
  }

  return problems;
}

/** Skills asked fewer than `MIN_SKILL_ITEMS` times in the whole course. */
export function thinSkills(
  files: readonly QualityFile[],
  allSkills: readonly string[],
): string[] {
  const count = new Map<string, number>(allSkills.map((s) => [s, 0]));
  for (const f of files) {
    walk(f.tree, (node) => {
      if (!isScoredQuestion(node)) return;
      for (const s of skillsOf(node)) count.set(s, (count.get(s) ?? 0) + 1);
    });
  }
  return [...count]
    .filter(([, n]) => n < MIN_SKILL_ITEMS)
    .map(
      ([s, n]) =>
        `skill ${s}: asked ${n} time(s); give it at least ${MIN_SKILL_ITEMS}`,
    );
}
