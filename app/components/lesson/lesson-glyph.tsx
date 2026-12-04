/**
 * A theory lesson's glyph (`lesson-glyphs.ts`): its two tones in the
 * colours of the nearest `.lesson-hue` (`lesson-glyph.css`), so a node can
 * set the hue once for its face and its glyph. A lesson without a glyph yet
 * draws nothing.
 */
import "./lesson-glyph.css";

import type * as React from "react";

import { type Glyph, type Layer, LESSON_GLYPHS } from "./lesson-glyphs";

export function lessonGlyph(lessonId: string): Glyph | undefined {
  return (LESSON_GLYPHS as Record<string, Glyph | undefined>)[lessonId];
}

export function LessonGlyph({
  lessonId,
  size = 40,
  ...props
}: Omit<React.SVGProps<SVGSVGElement>, "children"> & {
  lessonId: string;
  size?: number;
}) {
  const glyph = lessonGlyph(lessonId);
  if (!glyph) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      {...props}
    >
      {paths(glyph.soft).map((d) => (
        <path key={d} d={d} fill="var(--glyph-soft)" />
      ))}
      {paths(glyph.main).map((d) => (
        <path key={d} d={d} fill="var(--glyph-main)" />
      ))}
    </svg>
  );
}

function paths(layer: Layer): readonly string[] {
  return typeof layer === "string" ? [layer] : layer;
}

/** The style that puts a chapter's hue on a `.lesson-hue` element. */
export function hueStyle(hue: number): React.CSSProperties {
  return { "--ch-hue": hue } as React.CSSProperties;
}
