/**
 * The site's words about the signs stay true (owner, 2026-11-04 and
 * 2026-12-12): a count, never "every sign" (the chart has 145, a rival
 * advertises 144); 3D only for the signs that have a model; no em dashes.
 * Covers the posts, guides, help and the signs' own text.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SIGN_DETAILS } from "~/data/road-sign-details";
import signs3d from "~/data/road-signs-3d.json";
import { SIGN_3D_COUNT } from "~/lib/road-signs";

const ROOT = path.join(__dirname, "..");
const DIRS = ["blogs", "guides", "help"];

const files = DIRS.flatMap((dir) =>
  readdirSync(path.join(ROOT, dir))
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => path.join(dir, f)),
);

/** Claims the site may not make. */
const BANNED: [RegExp, string][] = [
  [/\bevery (kenyan )?road signs?\b/i, 'say how many, never "every sign"'],
  [
    /\ball (the )?(kenyan )?road signs\b/i,
    'say how many, never "all the signs"',
  ],
  [/\b83 (road )?signs\b|\ball 83\b/i, "the chart has 145 signs now"],
  [/spin (each|every) (sign|one)\b/i, "only some signs are in 3D"],
  [/—/, "no em dashes"],
];

describe("words about the signs", () => {
  it("says how many spin in 3D, from the 3D list", () => {
    expect(SIGN_3D_COUNT).toBe(signs3d.signs.length);
  });

  it.each(files)("%s makes no claim it cannot keep", (file) => {
    const text = readFileSync(path.join(ROOT, file), "utf8");
    const found = BANNED.filter(([re]) => re.test(text)).map(
      ([re, why]) => `${text.match(re)?.[0]}: ${why}`,
    );
    expect(found).toEqual([]);
  });

  it("the signs' own text names no claim it cannot keep", () => {
    const text = JSON.stringify(SIGN_DETAILS);
    expect(
      BANNED.filter(([re]) => re.test(text)).map(([, why]) => why),
    ).toEqual([]);
  });
});
