import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { LESSON_COMPONENTS } from "~/components/lesson/lesson-components";

import { BLOCK_PARTS, BLOCK_TYPES, KNOWN_TAGS } from "./block-types";
import {
  checkBoardLessons,
  checkLessons,
  checkLessonSource,
} from "./lessons-check";

// Whole-course checks: a second or two alone, longer on a busy machine
// (a pre-push beside other test runs). 30 s, as the database suites.
describe("the theory lessons", { timeout: 30_000 }, () => {
  it("have no problems (npm run lessons:check)", () => {
    expect(checkLessons(join(import.meta.dirname, "..", ".."))).toEqual([]);
  });

  it("and the board course's lessons have none either", () => {
    expect(checkBoardLessons(join(import.meta.dirname, "..", ".."))).toEqual(
      [],
    );
  });

  it("have a component for every tag a lesson may write", () => {
    const missing = [...KNOWN_TAGS].filter(
      (tag) => !Object.hasOwn(LESSON_COMPONENTS, tag),
    );
    expect(missing).toEqual([]);
    expect(Object.keys(BLOCK_TYPES).length).toBeGreaterThan(5);
    expect(BLOCK_PARTS.has("Option")).toBe(true);
  });
});

describe("the lesson rules", () => {
  const front = `---
objective: Something to learn here.
idea: The one thing this lesson teaches.
minutes: 4
sources:
  - handbook: 10
    pages: "44"
---
`;
  const card = (id: string) =>
    `<Teach id="${id}" title="The idea">\n  Why it works.\n  <Key>The point</Key>\n</Teach>`;
  const tf = (id: string, hint = false) =>
    `<TrueFalse id="${id}" answer="true" why="w" skills="stop-sign"${hint ? ' hint="h"' : ""}>s</TrueFalse>`;
  const teach = `${card("learn")}\n\n<WorkedExample id="watch">\n  <Step>I see it.</Step>\n  <Step>So I act.</Step>\n</WorkedExample>\n\n${tf("t0", true)}\n\n${card("learn-2")}`;
  const actions = ["t1", "t2", "t3"].map((id) => tf(id)).join("\n\n");

  it("passes a lesson that keeps them", () => {
    expect(
      checkLessonSource(
        `${front}\nRead this.\n\n${teach}\n\n${actions}\n`,
        "x",
      ),
    ).toEqual([]);
  });

  it("wants a lesson to teach before it asks, and not to ask too much", () => {
    const many = Array.from(
      { length: 7 },
      (_, i) =>
        `<TrueFalse id="m${i}" answer="true" why="w" skills="stop-sign">s</TrueFalse>`,
    ).join("\n\n");
    const problems = checkLessonSource(`${front}\n${many}\n`, "x").join("\n");
    expect(problems).toMatch(/m0: asked before the lesson teaches/);
    expect(problems).toMatch(/has no <Teach>/);
    expect(problems).toMatch(/has no <WorkedExample>/);
    expect(problems).toMatch(/asks 7 scored questions/);
    expect(problems).toMatch(/no scored question has a hint/);
  });

  it("wants short cards, each followed by a question", () => {
    const long = Array.from({ length: 95 }, () => "word").join(" ");
    const problems = checkLessonSource(
      `${front}\n<Teach id="a" title="A">\n  ${long}\n</Teach>\n\n<Teach id="b" title="B">\n  More.\n</Teach>\n\n<WorkedExample id="w">\n  <Step>s</Step>\n</WorkedExample>\n\n${["q1", "q2", "q3", "q4"].map((id, i) => tf(id, i === 0)).join("\n\n")}\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/a is 95 words; keep a card to 90/);
    expect(problems).toMatch(/b: two cards in a row/);
    expect(problems).toMatch(/asks 4 scored questions in a row/);
  });

  it("wants a because on every wrong answer", () => {
    const problems = checkLessonSource(
      `${front}\n${actions}\n\n<Choice id="c" why="w">\n  Q\n  <Option correct>A</Option>\n  <Option>B</Option>\n</Choice>\n`,
      "x",
    );
    expect(problems.join("\n")).toMatch(/"B" needs a because/);
  });

  it("refuses two reads in a row, long reads, too few actions, em dashes", () => {
    const long = Array.from({ length: 70 }, () => "word").join(" ");
    const problems = checkLessonSource(
      `${front}\nOne.\n\n---\n\nTwo — here.\n\n<TrueFalse id="t" answer="true" why="w">s</TrueFalse>\n\n${long}\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/follows another reading block/);
    expect(problems).toMatch(/keep a reading block to 60/);
    expect(problems).toMatch(/needs 4/);
    expect(problems).toMatch(/em dash/);
  });

  it("wants every scored block to name real skills", () => {
    const problems = checkLessonSource(
      `${front}\n${actions}\n\n<TrueFalse id="a" answer="true" why="w">s</TrueFalse>\n\n<TrueFalse id="b" answer="true" why="w" skills="no-such-skill">s</TrueFalse>\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/a: a scored block names its skills/);
    expect(problems).toMatch(/no skill "no-such-skill"/);
  });

  it("checks the talking sign blocks' signs", () => {
    const blocks = [
      `<ListenPick id="lp" sign="hospital" from="hospital,no-such-sign" why="w" skills="stop-sign">Q</ListenPick>`,
      `<NameIt id="ni" signs="in,out" />`,
      `<SignSprint id="ss" category="nothing" seconds={200} />`,
      `<ListenPick id="lp2" sign="route-confirmatory-sign" from="route-confirmatory-sign-1-15,taxi" why="w" skills="stop-sign">Q</ListenPick>`,
    ].join("\n\n");
    const problems = checkLessonSource(
      `${front}\n${teach}\n\n${blocks}\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/"no-such-sign" names no sign/);
    expect(problems).toMatch(/ListenPick from> repeats the sign heard/);
    expect(problems).toMatch(/NameIt signs>: three to six signs/);
    expect(problems).toMatch(/category="nothing"> is no class of sign/);
    expect(problems).toMatch(/needs at least 4 signs/);
    expect(problems).toMatch(/seconds> is a number from 20 to 90/);
    expect(problems).toMatch(/two of its signs have the same name/);

    const right = [
      `<ListenPick id="lp" sign="hospital" from="parking-place,bus-stop,taxi" why="w" skills="stop-sign">Q</ListenPick>`,
      `<NameIt id="ni" signs="in,out,no-exit" />`,
      `<SignSprint id="ss" category="informatory" seconds={45} />`,
    ].join("\n\n");
    expect(
      checkLessonSource(`${front}\n${teach}\n\n${right}\n`, "x").filter((p) =>
        /ListenPick|NameIt|SignSprint/.test(p),
      ),
    ).toEqual([]);
  });

  it("turns only a sign that has a 3D model", () => {
    const check = (slug: string) =>
      checkLessonSource(
        `${front}\n${teach}\n\n<TurnSign id="t" slug="${slug}" />\n`,
        "x",
      ).filter((p) => /TurnSign/.test(p));
    expect(check("no-such-sign").join("\n")).toMatch(/names no sign/);
    // Keep left (M.5) is the one chart 1 sign the 3D trainer has no model of.
    expect(check("pass-to-the-left").join("\n")).toMatch(/no 3D model/);
    expect(check("stop")).toEqual([]);
  });

  it("checks the frontmatter and the signs named", () => {
    const problems = checkLessonSource(
      `---\nminutes: 4\n---\n\n${actions}\n\n<Choice id="c" why="w">\n  Q <SignArt slug="no-such-sign" />\n  <Option correct>A</Option>\n</Choice>\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/frontmatter objective/);
    expect(problems).toMatch(/names no sign/);
  });

  it("passes the swipe, typed, matching, picture, estimate and lane blocks written right", () => {
    const blocks = [
      `<Swipe id="sw" left="Legal" right="Not legal" why="w" skills="stop-sign" hint="h">\n  Q\n  <Item side="left" because="b">A</Item>\n  <Item side="right" because="b">B</Item>\n</Swipe>`,
      `<TypeIn id="ty" answer="50" also="fifty" unit="km/h" why="w" skills="stop-sign">Q</TypeIn>`,
      `<Match id="ma" why="w" skills="stop-sign">\n  Q\n  <Pair leftSign="stop" right="Stop" />\n  <Pair left="A" right="B" />\n</Match>`,
      card("learn-3"),
      `<FocusQuiz id="fq" image="/assets/road-signs/road-signs.v2.svg">\n  Q\n  <Region x={7} y={2.5} w={6.7} h={12.8} label="Bend left" />\n</FocusQuiz>`,
      `<Estimate id="es" min={0} max={120} answer={53} tolerance={6} why="w" skills="stop-sign">Q</Estimate>`,
      `<LaneRoutes id="lr" lanes={4} lane={2} why="w" skills="stop-sign">Q</LaneRoutes>`,
      `<KeepLeft id="kl" mode="watch">Watch.</KeepLeft>`,
    ].join("\n\n");
    expect(
      checkLessonSource(
        `${front}\nRead this.\n\n${card("learn")}\n\n<WorkedExample id="watch">\n  <Step>I see it.</Step>\n</WorkedExample>\n\n${card("learn-2")}\n\n${blocks}\n`,
        "x",
      ),
    ).toEqual([]);
  });

  it("checks the newer blocks' attributes and parts", () => {
    const problems = checkLessonSource(
      `${front}\n${actions}\n\n<Swipe id="sw" left="L" right="R" why="w" skills="stop-sign">\n  Q\n  <Item side="up" because="b">A</Item>\n</Swipe>\n\n<TypeIn id="ty" answer="much-too-long-answer" why="w" skills="stop-sign">Q</TypeIn>\n\n<Match id="ma" why="w" skills="stop-sign">\n  <Pair leftSign="no-such-sign" right="x" />\n</Match>\n\n<FocusQuiz id="fq" image="/a.svg">\n  <Region x={90} y={0} w={20} h={10} label="Off" />\n</FocusQuiz>\n\n<Estimate id="es" min={10} max={5} answer={50} tolerance={2} why="w" skills="stop-sign">Q</Estimate>\n\n<LaneRoutes id="lr" lanes={3} lane={4} why="w" skills="stop-sign">Q</LaneRoutes>\n\n<KeepLeft id="kl" mode="drive" />\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/at least 2 <Item>s/);
    expect(problems).toMatch(/side="up"/);
    expect(problems).toMatch(/keep it to 12/);
    expect(problems).toMatch(/needs 2 to 6 pairs \(it has 1\)/);
    expect(problems).toMatch(/leftSign="no-such-sign"> names no sign/);
    expect(problems).toMatch(/runs off the picture/);
    expect(problems).toMatch(/min is below max/);
    expect(problems).toMatch(/off its scale/);
    expect(problems).toMatch(/<LaneRoutes lane="4"> is not a lane of 3/);
    expect(problems).toMatch(/the only mode is watch/);
  });

  it("holds a road test's own questions to its rules", () => {
    const problems = checkLessonSource(
      `${front}\nRead this.\n\n${actions}\n\n<Choice id="g" predict>\n  Q\n  <Option>A</Option>\n</Choice>\n`,
      "x",
      { roadTest: true },
    ).join("\n");
    expect(problems).toMatch(/asks questions only \(no Read\)/);
    expect(problems).toMatch(/g: a road test has no guesses/);
    expect(problems).toMatch(/a road test needs 12/);
  });
});
