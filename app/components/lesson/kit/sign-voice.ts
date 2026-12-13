/**
 * A sign saying its own name in a lesson: every sign on our chart has a
 * clip (`audioSrc`, `npm run signs:voices`), played through the one Web
 * Audio voice in `app/lib/sounds.ts`, so a new clip stops the last.
 *
 * A sign speaks only when tapped, never on its own, and never where its
 * name would answer a question still being asked: inside an answer button,
 * or anywhere in a scored block the learner has not answered yet.
 */
import * as React from "react";

import {
  CHART_SRC,
  type SignPage,
  signPageBySlug,
} from "~/lib/road-sign-pages";
import {
  playVoice,
  stopVoice,
  subscribeVoice,
  voiceNow,
  warmVoice,
} from "~/lib/sounds";

import { BlockContext, LessonContext } from "../lesson-runtime";
import { useInAnswer } from "./term";

/** Whether this clip is the one sounding (or loading) now. */
export function useSpeaking(src: string | undefined): boolean {
  return React.useSyncExternalStore(
    subscribeVoice,
    () => Boolean(src) && voiceNow() === src,
    () => false,
  );
}

/** May a sign here say its name when tapped? */
export function useMaySpeak(): boolean {
  const lesson = React.use(LessonContext);
  const may = useMayName();
  return may && (!lesson || lesson.sound);
}

/**
 * May a sign here show its name at all (a lab sign's caption, its voice)?
 * Not inside an answer, and not in a question still being asked.
 */
export function useMayName(): boolean {
  const lesson = React.use(LessonContext);
  const scope = React.use(BlockContext);
  const inAnswer = useInAnswer();
  if (inAnswer) return false;
  // Outside a lesson (a glossary sheet on a page): a tap is a tap.
  if (!lesson) return true;
  if (!scope) return true;
  const info = lesson.blocks[scope.index];
  if (!info?.scored) return true;
  if (lesson.preview || lesson.revise) return true;
  // A question: only once it is answered, so the name never gives it away.
  const kept = lesson.saved?.blocks[scope.id];
  return scope.status === "done" || Boolean(kept && kept.hash === info.hash);
}

/** Fetch and decode a clip once its sign scrolls near the screen. */
export function useWarmOnView<T extends Element>(
  src: string | undefined,
): React.RefCallback<T> {
  return React.useCallback(
    (el: T | null) => {
      if (!el || !src) return;
      if (typeof IntersectionObserver === "undefined") {
        warmVoice(src);
        return;
      }
      const seen = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          warmVoice(src);
          seen.disconnect();
        },
        { rootMargin: "200px" },
      );
      seen.observe(el);
      return () => seen.disconnect();
    },
    [src],
  );
}

/** The signs a block names, `"in,out,no-exit"`, in that order (unknown dropped). */
export function signsNamed(list: string | undefined): SignPage[] {
  return (list ?? "")
    .split(",")
    .map((slug) => signPageBySlug(slug.trim()))
    .filter((sign): sign is SignPage => Boolean(sign));
}

/**
 * A block's own voice: what it says later is its to cancel. `say` plays a
 * clip now or after a pause (cancelling anything this block still had
 * waiting), `hush` stops it. Leaving the block (it is no longer the one in
 * play, or it unmounts) hushes it, but only the clip it started itself, so
 * the next block's first word is never cut by the one before it.
 */
export function useBlockVoice(active: boolean): {
  say: (
    src: string | undefined,
    opts?: { delay?: number; onEnd?: () => void },
  ) => void;
  hush: () => void;
} {
  const timers = React.useRef<number[]>([]);
  const mine = React.useRef<string | null>(null);
  const cancel = React.useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);
  const hush = React.useCallback(() => {
    cancel();
    if (mine.current && voiceNow() === mine.current) stopVoice();
    mine.current = null;
  }, [cancel]);
  const say = React.useCallback(
    (
      src: string | undefined,
      { delay = 0, onEnd }: { delay?: number; onEnd?: () => void } = {},
    ) => {
      cancel();
      const go = () => {
        mine.current = src ?? null;
        playVoice(src, onEnd);
      };
      if (delay > 0) timers.current.push(window.setTimeout(go, delay));
      else go();
    },
    [cancel],
  );
  React.useEffect(() => {
    if (!active) hush();
  }, [active, hush]);
  React.useEffect(() => hush, [hush]);
  return React.useMemo(() => ({ say, hush }), [say, hush]);
}

let chartReady: Promise<void> | null = null;

/**
 * The chart's one picture, every sign's face, fetched and decoded: resolved
 * once a sign can be drawn at once (or it failed; a sign then draws late).
 */
export function loadSignPictures(): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  chartReady ??= new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.src = CHART_SRC;
    const done = () => resolve();
    if (typeof img.decode === "function") img.decode().then(done, done);
    else {
      img.onload = done;
      img.onerror = done;
    }
  });
  return chartReady;
}
