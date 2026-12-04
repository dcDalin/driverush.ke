/**
 * The glossary is merged from parts (`glossary.ts`): a word defined in two
 * parts would silently keep only the last, and lessons written against
 * the other would show the wrong words. Every id is defined once, its
 * words are short and plain, and its picture is a real sign, or the 3D
 * board on that part.
 */
import { describe, expect, it } from "vitest";

import { boardStillProblem } from "~/lib/lesson/board-stills";
import { signPageBySlug } from "~/lib/road-sign-pages";

import { TERMS as BOARD } from "../board/glossary";
import { CORE, type GlossaryTerm } from "./glossary";
import { TERMS as BOARD_AND_JUNCTIONS } from "./glossary/board-and-junctions";
import { TERMS as CAR_AND_TEST } from "./glossary/car-and-test";
import { TERMS as ROAD_USERS } from "./glossary/road-users";
import { TERMS as SIGNS_AND_ROADS } from "./glossary/signs-and-roads";
import { TERMS as SPEED_AND_CONDITIONS } from "./glossary/speed-and-conditions";

const PARTS: Record<string, Record<string, GlossaryTerm>> = {
  core: CORE,
  "signs-and-roads": SIGNS_AND_ROADS,
  "board-and-junctions": BOARD_AND_JUNCTIONS,
  "road-users": ROAD_USERS,
  "speed-and-conditions": SPEED_AND_CONDITIONS,
  "car-and-test": CAR_AND_TEST,
  board: BOARD,
};

describe("the glossary", () => {
  it("defines each word once", () => {
    const where = new Map<string, string[]>();
    for (const [part, terms] of Object.entries(PARTS)) {
      for (const id of Object.keys(terms)) {
        where.set(id, [...(where.get(id) ?? []), part]);
      }
    }
    const twice = [...where].filter(([, parts]) => parts.length > 1);
    expect(twice.map(([id, parts]) => `${id}: ${parts.join(", ")}`)).toEqual(
      [],
    );
  });

  it("says each in plain, short words", () => {
    const problems: string[] = [];
    for (const terms of Object.values(PARTS)) {
      for (const [id, t] of Object.entries(terms)) {
        const words = [t.term, t.short, t.more ?? ""].join(" ");
        if (words.includes("—")) problems.push(`${id}: em dash`);
        if (t.short.length > 160) problems.push(`${id}: short is too long`);
        if (t.art && "sign" in t.art && !signPageBySlug(t.art.sign)) {
          problems.push(`${id}: no sign ${t.art.sign}`);
        }
        // A board word shows the real 3D table on that part.
        if (t.art && "board" in t.art && boardStillProblem(t.art.board)) {
          problems.push(
            `${id}: board ${t.art.board} ${boardStillProblem(t.art.board)}`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
