import { describe, expect, it } from "vitest";

import { THEORY_COURSE, theoryLessons } from "~/content/theory/course";

import {
  CHAPTER_HUES,
  type Glyph,
  type Layer,
  LESSON_GLYPHS,
} from "./lesson-glyphs";

const glyphs = LESSON_GLYPHS as Record<string, Glyph | undefined>;
const paths = (layer: Layer) => (typeof layer === "string" ? [layer] : layer);

/**
 * Every point a path passes through: end points only, as a curve's control
 * point and an arc's radii are not drawn.
 */
function points(d: string): [number, number][] {
  const out: [number, number][] = [];
  for (const [, cmd, args] of d.matchAll(/([MLQA])([^MLQAZ]*)/g)) {
    const n = args!
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const xy = cmd === "A" ? n.slice(5) : cmd === "Q" ? n.slice(2) : n;
    for (let i = 0; i + 1 < xy.length; i += 2) out.push([xy[i]!, xy[i + 1]!]);
  }
  return out;
}

describe("lesson glyphs", () => {
  it("draws every lesson, each its own picture", () => {
    const drawn = theoryLessons().map(({ lesson }) =>
      JSON.stringify(glyphs[lesson.id]),
    );
    expect(drawn).not.toContain(undefined);
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it("draws no lesson the course has dropped", () => {
    const ids = new Set(theoryLessons().map(({ lesson }) => lesson.id));
    expect(Object.keys(LESSON_GLYPHS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("gives every chapter its own hue", () => {
    const hues = THEORY_COURSE.chapters.map(
      (c) => (CHAPTER_HUES as Record<string, number>)[c.id],
    );
    expect(hues).not.toContain(undefined);
    expect(new Set(hues).size).toBe(hues.length);
  });

  it("keeps both layers and stays inside the live area", () => {
    const outside: string[] = [];
    for (const [id, glyph] of Object.entries(LESSON_GLYPHS)) {
      for (const layer of [glyph.soft, glyph.main]) {
        const ds = paths(layer);
        expect(ds.length, id).toBeGreaterThan(0);
        for (const d of ds) {
          expect(d, id).not.toMatch(/NaN|undefined/);
          for (const [x, y] of points(d)) {
            if (x < 1.75 || x > 22.25 || y < 1.75 || y > 22.25) {
              outside.push(`${id} at ${x}, ${y}`);
            }
          }
        }
      }
    }
    expect(outside).toEqual([]);
  });
});
