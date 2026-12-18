/**
 * A drag card (Order, Match, Fill in the gap) holds a finger with
 * Tailwind's `touch-none`, a utility in `@layer utilities`. A style sheet
 * rule outside any layer beats every layer, so a global
 * `button { touch-action: manipulation }` left unlayered let the page
 * scroll under the finger and no card could be dragged on a phone
 * (2026-12-13). Global `touch-action` rules live in `@layer base`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const APP = path.join(import.meta.dirname, "../../..");
const GLOBAL_SHEETS = ["app.css", "motion.css", "pwa.css"];

/** Each `touch-action` declaration, with the at-rules around it. */
function touchActions(css: string): { line: number; within: string[] }[] {
  const found: { line: number; within: string[] }[] = [];
  const stack: string[] = [];
  let head = "";
  let line = 1;
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) =>
    c.replace(/[^\n]/g, " "),
  );
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") line++;
    if (ch === "{") {
      stack.push(head.trim());
      head = "";
    } else if (ch === "}") {
      stack.pop();
      head = "";
    } else if (ch === ";") {
      if (/^\s*touch-action\s*:/.test(head)) {
        found.push({ line, within: [...stack] });
      }
      head = "";
    } else {
      head += ch;
    }
  }
  return found;
}

describe("drag cards on a phone", () => {
  it("no global rule sets touch-action outside a layer", () => {
    for (const sheet of GLOBAL_SHEETS) {
      const css = readFileSync(path.join(APP, sheet), "utf8");
      for (const { line, within } of touchActions(css)) {
        expect(
          within.some((at) => at.startsWith("@layer")),
          `${sheet}:${line} sets touch-action outside @layer`,
        ).toBe(true);
      }
    }
  });

  it("finds a declaration and its layer", () => {
    const css =
      "@layer base {\n  a { touch-action: none; }\n}\nb { touch-action: auto; }";
    expect(touchActions(css)).toEqual([
      { line: 2, within: ["@layer base", "a"] },
      { line: 4, within: ["b"] },
    ]);
  });
});
