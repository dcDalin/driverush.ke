/**
 * The theory drill's questions: each one asked once, answered with a
 * source, every picture it names real, and its two voice clips recorded
 * from the words it has now (a reworded question fails here until
 * `npm run drill:voices` is run).
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { SIGNAL_SCENES } from "~/components/theory-drill/arm-signal-poses";
import { parseLamps } from "~/lib/lesson/lights";
import { isRoadLine } from "~/lib/lesson/road-lines";
import { signPageBySlug } from "~/lib/road-sign-pages";

import {
  ALL_DRILL_QUESTIONS,
  DRILL_ARMS_READY,
  DRILL_QUESTIONS,
  DRILL_SOUNDS_READY,
  DRILL_STILLS_READY,
  DRILL_TOPICS,
  type DrillShow,
  drillSoundSrc,
} from "./theory-drill";
import { BANTER, INSTRUCTOR } from "./theory-drill-instructor";
import voices from "./theory-drill-voices.json";

const { clips, banter } = voices as {
  clips: Record<string, { text: string }>;
  banter: Record<string, Record<string, { text: string }[]>>;
};
const pub = (path: string) => join(process.cwd(), "public", path);

const shown = (): [string, DrillShow][] =>
  ALL_DRILL_QUESTIONS.flatMap((q) =>
    [...(q.show ?? []), ...(q.showAnswer ?? [])].map(
      (item) => [q.id, item] as [string, DrillShow],
    ),
  );

describe("the theory drill's questions", () => {
  it("gives every question its own lasting id", () => {
    const ids = ALL_DRILL_QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("asks each question once", () => {
    const asked = ALL_DRILL_QUESTIONS.map((q) => q.q);
    expect(new Set(asked).size).toBe(asked.length);
  });

  it("answers every question, and says where the answer comes from", () => {
    for (const q of ALL_DRILL_QUESTIONS) {
      expect(q.answers.length, q.id).toBeGreaterThan(0);
      for (const point of q.answers) expect(point.trim(), q.id).not.toBe("");
      expect(q.source.trim(), q.id).not.toBe("");
    }
  });

  it("never uses an em dash", () => {
    for (const q of ALL_DRILL_QUESTIONS) {
      expect(JSON.stringify(q), q.id).not.toContain("—");
    }
  });

  it("files every question under a known topic, and every topic has some", () => {
    const topics = new Set(DRILL_TOPICS.map((t) => t.id));
    for (const q of ALL_DRILL_QUESTIONS)
      expect(topics.has(q.topic), q.id).toBe(true);
    for (const t of DRILL_TOPICS) {
      expect(
        DRILL_QUESTIONS.some((q) => q.topic === t.id),
        t.id,
      ).toBe(true);
    }
  });

  it("names only real signs, lights and lines", () => {
    for (const [id, item] of shown()) {
      if (item.kind === "sign")
        expect(signPageBySlug(item.slug), `${id}: ${item.slug}`).toBeTruthy();
      if (item.kind === "line") expect(isRoadLine(item.line), id).toBe(true);
      if (item.kind === "light") {
        const named = item.lamps.split(/\s+/).filter(Boolean);
        expect(parseLamps(item.lamps), id).toHaveLength(named.length);
      }
    }
  });

  it("has on disk every picture and sound it calls ready", () => {
    for (const arm of DRILL_ARMS_READY)
      expect(SIGNAL_SCENES[arm], arm).toBeTruthy();
    for (const still of DRILL_STILLS_READY)
      expect(
        existsSync(pub(`assets/theory-drill/stills/${still}.webp`)),
        still,
      ).toBe(true);
    for (const clip of DRILL_SOUNDS_READY) {
      // Kept a year by its address, so it carries a version.
      const [path, version] = drillSoundSrc(clip)!.split("?v=");
      expect(version, clip).toMatch(/^\d+$/);
      expect(existsSync(pub(path!)), clip).toBe(true);
    }
  });

  it.each(
    ALL_DRILL_QUESTIONS.flatMap((q) => [[q, "q"] as const, [q, "a"] as const]),
  )("has a clip of %s saying its words now (%s)", (q, part) => {
    const key = `${q.id}-${part}`;
    const lines = INSTRUCTOR[q.id]!;
    expect(clips[key]?.text, `${key}: run npm run drill:voices`).toBe(
      part === "q" ? lines.ask : lines.tell,
    );
    expect(existsSync(pub(`assets/theory-drill/sounds/${key}.mp3`)), key).toBe(
      true,
    );
  });

  it.each(ALL_DRILL_QUESTIONS.map((q) => [q.id, q] as const))(
    "has the instructor's words for %s: one sentence a point, so the marks keep step",
    (id, q) => {
      const lines = INSTRUCTOR[id];
      expect(lines, id).toBeDefined();
      const sentences = lines!.tell.match(/[.!?](?=\s|$)/g) ?? [];
      expect(sentences.length, lines!.tell).toBe(q.answers.length);
    },
  );

  it("has every line between questions in every instructor's voice", () => {
    const voicesUsed = new Set(
      Object.values(clips).map((c) => (c as { voice?: string }).voice),
    );
    expect([...voicesUsed].sort()).toEqual(Object.keys(banter).sort());
    for (const [voice, moments] of Object.entries(banter)) {
      for (const [moment, lines] of Object.entries(BANTER)) {
        expect(
          moments[moment]?.map((l) => l.text),
          `${voice} ${moment}: run npm run drill:voices`,
        ).toEqual(lines);
        lines.forEach((_, n) =>
          expect(
            existsSync(
              pub(
                `assets/theory-drill/sounds/banter/${voice}/${moment}-${n}.mp3`,
              ),
            ),
            `${voice}/${moment}-${n}`,
          ).toBe(true),
        );
      }
    }
  });
});
