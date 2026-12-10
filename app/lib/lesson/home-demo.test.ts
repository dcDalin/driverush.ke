import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import { THEORY_COURSE, theoryLessons } from "~/content/theory/course";

import type { BlockInfo } from "./block-types";
import { HOME_DEMO, seedHomeDemo } from "./home-demo";
import { activeAttempt, resumeAt, useTheoryStore } from "./theory-store";
import { BLOCK_STILLS } from "./world/block-stills.gen";

const first = theoryLessons()[0];
const source = readFileSync(
  path.join(process.cwd(), "app/content/theory", first?.lesson.file ?? ""),
  "utf8",
);

const hook: BlockInfo = {
  id: HOME_DEMO.blockId,
  type: "JunctionScene",
  scored: false,
  weight: 1,
  hash: "abc123",
  skills: [],
};
const second: BlockInfo = { ...hook, id: "give-way", scored: true };

describe("the home page's opening question", () => {
  it("is the first block of the first lesson", () => {
    expect(first?.lesson.id).toBe(HOME_DEMO.lessonId);
    expect(first?.chapter.id).toBe(HOME_DEMO.chapterId);
    expect(THEORY_COURSE.chapters[0]?.lessons[0]?.id).toBe(HOME_DEMO.lessonId);
    // The first tag the lesson writes: a guess at a STOP sign, with the
    // boda boda the home page's scene also hides.
    const opening = /<[A-Z][A-Za-z]*[^>]*>/.exec(source)?.[0];
    expect(opening).toBe(
      `<JunctionScene id="${HOME_DEMO.blockId}" sign="stop" predict boda>`,
    );
  });

  it("says what the lesson says, word for word", () => {
    expect(source).toContain(HOME_DEMO.prompt);
    for (const option of HOME_DEMO.options) {
      expect(source).toContain(
        `<Option outcome="${option.outcome}" because="${option.because}">${option.label}</Option>`,
      );
    }
    expect(source).toContain(`minutes: ${HOME_DEMO.minutes}`);
  });

  it("lists its answers in the lesson's order (an answer is saved by its place)", () => {
    const places = HOME_DEMO.options.map((o) =>
      source.indexOf(`outcome="${o.outcome}"`),
    );
    expect(places.every((at) => at > 0)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
  });
});

describe("seedHomeDemo", () => {
  beforeEach(() => {
    useTheoryStore.setState({ lessons: {}, play: {}, mistakes: {} });
  });

  it("carries the answer into the lesson's first block, picked but not yet played", () => {
    expect(seedHomeDemo([hook, second], 0, 1000)).toBe(true);
    const attempt = activeAttempt(
      useTheoryStore.getState(),
      HOME_DEMO.lessonId,
    );
    // Nothing is recorded: a wrong pick is not saved as right.
    expect(attempt?.blocks).toEqual({});
    expect(attempt?.drafts?.[hook.id]).toEqual({
      answer: 0,
      phase: "answering",
      misses: 0,
    });
    // The lesson opens at that question, to play it out there.
    expect(resumeAt([hook, second], attempt)).toBe(0);
  });

  it("leaves a lesson already under way alone", () => {
    useTheoryStore.getState().start(HOME_DEMO.lessonId, 500);
    expect(seedHomeDemo([hook, second], 0, 1000)).toBe(false);
    expect(
      activeAttempt(useTheoryStore.getState(), HOME_DEMO.lessonId)?.blocks,
    ).toEqual({});
  });

  it("does nothing when the lesson no longer opens on this question", () => {
    expect(seedHomeDemo([second, hook], 1)).toBe(false);
    expect(seedHomeDemo([{ ...hook, scored: true }], 1)).toBe(false);
    expect(seedHomeDemo([], 1)).toBe(false);
    expect(useTheoryStore.getState().play).toEqual({});
  });

  it("has an opening still, which the home page shows before its 3D", () => {
    const still =
      BLOCK_STILLS[
        `/theory/${HOME_DEMO.chapterId}/${HOME_DEMO.lessonId}#${HOME_DEMO.blockId}`
      ];
    expect(still).toBeTruthy();
    expect(
      readFileSync(path.join(process.cwd(), "public", still ?? "")).length,
    ).toBeGreaterThan(0);
  });
});
