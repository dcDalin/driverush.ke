/**
 * What the path's nodes and the columns' cards know about a stop: its
 * words, its lock, and warming its lesson as a finger lands.
 */
import * as React from "react";

import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import type { Stop } from "~/lib/lesson/course-progress";
import { stopAction, stopStatus, stopTitle } from "~/lib/lesson/course-tree";
import {
  lessonFree,
  roadTestFree,
  useLessonWall,
} from "~/lib/lesson/theory-paywall";

/**
 * Whether the tree also marks the free stops "Free" (the course map, for a
 * learner without a pass, where free and paid are weighed side by side).
 */
export const ShowFreeContext = React.createContext(false);

export function useStop(stop: Stop) {
  const free =
    stop.kind === "lesson"
      ? lessonFree(stop.chapter, stop.lesson)
      : roadTestFree(stop.chapter);
  const walled = useLessonWall(free);
  const showFree = React.useContext(ShowFreeContext);
  const title = stopTitle(stop);
  const file = stop.kind === "lesson" ? stop.lesson.file : null;
  const warm = React.useCallback(() => {
    if (file) warmLessonWhole(file);
  }, [file]);
  return {
    walled,
    /** Say "Free" on it: the map asks, and it is free. */
    markFree: showFree && free,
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
