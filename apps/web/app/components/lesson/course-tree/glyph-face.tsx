/**
 * A lesson's round face on the path: its glyph (`lesson-glyph.tsx`) in its
 * chapter's hue, tilted, straightening under the pointer, on a face that
 * says its state. To do: plain. Done: the chapter's tint, and a tick.
 * Next: a rush edge that breathes, and Play. Locked: the glyph greyed, and
 * a lock. It stands on a lip and sinks when pressed (`raised`).
 *
 * `group` belongs to the link around it, so hovering the whole stop
 * straightens the glyph.
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import { hueStyle, LessonGlyph } from "~/components/lesson/lesson-glyph";

import { CornerBadge } from "./stop-parts";

export type FaceState = "todo" | "done" | "next";

export function GlyphFace({
  lessonId,
  hue,
  state,
  locked = false,
  tilt = true,
  className,
  children,
}: {
  lessonId: string;
  hue: number;
  state: FaceState;
  locked?: boolean;
  /** Off for the review page's upright copy. */
  tilt?: boolean;
  className?: string;
  /** Drawn over the face: a part played's ring. */
  children?: React.ReactNode;
}) {
  const done = state === "done" && !locked;
  const next = state === "next" && !locked;
  return (
    <span
      style={hueStyle(hue)}
      data-muted={locked ? "" : undefined}
      className={cn(
        "lesson-hue course-node relative grid size-16 raised place-items-center rounded-full border-2 transition-transform duration-300 ease-out group-hover:scale-[1.04]",
        locked
          ? "border-line bg-surface lip-paper"
          : done
            ? "border-[var(--hue-line)] bg-[var(--hue-tint)] [--lip-color:var(--hue-lip)]"
            : next
              ? "course-next border-rush bg-surface lip-rush"
              : "border-line bg-surface lip-tile",
        className,
      )}
    >
      <span
        className={cn(
          "transition-transform duration-300 ease-out",
          tilt &&
            "rotate-[30deg] group-hover:rotate-0 group-focus-visible:rotate-0",
        )}
      >
        <LessonGlyph lessonId={lessonId} size={40} />
      </span>
      {children}
      <CornerBadge
        done={done}
        next={next}
        locked={locked}
        className="-top-1.5 -right-1.5"
      />
    </span>
  );
}
