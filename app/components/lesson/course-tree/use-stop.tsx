/**
 * What the path's nodes and the columns' cards know about a stop: its
 * words, its lock, and warming its lesson as a finger lands.
 */
import * as React from "react";

import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import type { Stop } from "~/lib/lesson/course-progress";
import { stopAction, stopStatus, stopTitle } from "~/lib/lesson/course-tree";
import {
  FREE_CHAPTERS,
  lessonFree,
  useLessonWall,
} from "~/lib/lesson/theory-paywall";

export function useStop(stop: Stop) {
  const free =
    stop.kind === "lesson"
      ? lessonFree(stop.chapter, stop.lesson)
      : stop.chapter.n <= FREE_CHAPTERS;
  const walled = useLessonWall(free);
  const title = stopTitle(stop);
  const file = stop.kind === "lesson" ? stop.lesson.file : null;
  const warm = React.useCallback(() => {
    if (file) warmLessonWhole(file);
  }, [file]);
  return {
    walled,
    title,
    status: stopStatus(stop, walled),
    action: stopAction(stop),
    done: stop.state === "done",
    next: stop.state === "next",
    /** Said to a screen reader: the name, then what is special about it. */
    label: `${stop.kind === "road_test" ? `Road test: ${stop.chapter.title}` : title}${
      stop.state === "done" ? ", done" : ""
    }${walled ? ", needs a pass" : ""}${stop.state === "next" ? ", up next" : ""}`,
    /** The lesson's own chunk is asked for as the pointer or finger lands. */
    warmProps: { onPointerEnter: warm, onFocus: warm, onTouchStart: warm },
  };
}

/** A title whose hyphenated words ("4-second") never break at the hyphen. */
export function keepWhole(text: string): React.ReactNode {
  const parts = text.split(/(\S+-\S+)/);
  return parts.length === 1
    ? text
    : parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      );
}
