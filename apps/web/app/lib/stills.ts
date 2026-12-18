/**
 * The courses' 3D stills: real pictures of the product, in HD, the same
 * files on every environment (owner, 2026-12-05). The board's table, low
 * beside a plain car (`lib/board/poster.ts`), the signs trainer's own
 * models on the roadside, and a theory lesson's own street scene. Each comes at 1200 and 2400 wide, with its blur.
 *
 * Taken from `/tools/og?card=<id>` by `scripts/build-og-images.mjs`
 * (`npm run build:og`), which also writes the blurs (`stills.gen.ts`).
 * After a redraw, bump that still's `?v=`.
 */
import type { CSSProperties } from "react";

import {
  BOARD_STILL_BLUR,
  SIGNS_STILL_BLUR,
  THEORY_STILL_BLUR,
} from "./stills.gen";

export type Still = {
  /** 1200 x 630. */
  src: string;
  /** 2400 x 1260, for sharp screens. */
  src2x: string;
  /** Both, for an `<img srcSet>`. */
  srcSet: string;
  /** Its ThumbHash drawn as a tiny PNG (a data URL). */
  blur: string;
};

function still(id: string, version: number, blur: string): Still {
  const src = `/og/${id}.webp?v=${version}`;
  const src2x = `/og/${id}-2400.webp?v=${version}`;
  return { src, src2x, srcSet: `${src} 1200w, ${src2x} 2400w`, blur };
}

export const STILLS = {
  board: still("board-3d", 2, BOARD_STILL_BLUR),
  signs: still("signs-3d", 1, SIGNS_STILL_BLUR),
  theory: still("theory-3d", 2, THEORY_STILL_BLUR),
} as const;

/**
 * A still's blur under it while it loads: the `<img>`'s own background,
 * placed as its `object-position` places the picture, so the blur and the
 * still line up. No script: it is there from the first paint.
 */
export function stillBlur(still: Still, position: string): CSSProperties {
  return {
    backgroundImage: `url("${still.blur}")`,
    backgroundSize: "cover",
    backgroundPosition: position,
  };
}
