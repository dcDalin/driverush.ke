import { readFileSync } from "node:fs";
import path from "node:path";

import {
  SkeletonCard,
  SkeletonGroup,
  SkeletonRows,
  SkeletonTable,
} from "@workspace/ui/components/ui/skeleton";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

describe("skeletons", () => {
  it("say once what is loading, and hide their pieces", () => {
    const html = renderToString(
      <SkeletonGroup label="Loading your course">
        <SkeletonCard />
        <SkeletonRows rows={2} />
        <SkeletonTable rows={2} cols={3} />
      </SkeletonGroup>,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading your course");
    expect(html).toContain('data-slot="skeleton"');
    // Every piece is hidden from screen readers; only the label is read.
    const pieces = html.match(/data-slot="skeleton"/g) ?? [];
    const hidden = html.match(/aria-hidden="true"[^>]*data-slot="skeleton"/g);
    expect(hidden?.length).toBe(pieces.length);
  });

  it("breathe with opacity only, and hold still under reduced motion", () => {
    const css = readFileSync(
      path.join(import.meta.dirname, "./motion.css"),
      "utf8",
    );
    const pulse = css.slice(css.indexOf("@keyframes dr-pulse"));
    expect(pulse.slice(0, pulse.indexOf("}\n}"))).not.toMatch(
      /transform|background/,
    );
    const reduced = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(reduced).toContain(".dr-skeleton");
  });
});
