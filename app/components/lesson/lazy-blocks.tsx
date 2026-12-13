/**
 * The heavier pieces of a lesson, each fetched only by a lesson that uses
 * it: the scenes and labs, the tap-a-picture block, and the inline art
 * that brings data with it (a road sign needs the whole sign chart). A
 * lesson with one scene used to download all seven.
 *
 * Nothing waits on them in play. The build lists the tags each lesson
 * writes (`uses`, `remark-lesson-blocks.ts`); the player fetches exactly
 * those before it shows the lesson (`preloadLesson`), and the course page
 * fetches them with the lesson it warms (`warmLessonWhole`). A piece that is here
 * renders at once; one that somehow is not suspends its own block only.
 */
import * as React from "react";

import { importWithRetry } from "~/lib/import-with-retry";
import { loadLesson } from "~/lib/lesson/lesson-modules";
import type { LessonModule } from "~/lib/lesson/lesson-types";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

// Each piece's props are its own; the lesson's MDX is what passes them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Piece = React.ComponentType<any>;

const LOADERS = {
  // The scenes play their traffic live in 3D: nothing to fetch but code.
  JunctionScene: () =>
    import("./custom/junction-scene").then((m) => m.JunctionScene),
  StoppingDistanceLab: () =>
    import("./custom/stopping-distance-lab").then((m) => m.StoppingDistanceLab),
  TrafficLights: () =>
    import("./custom/traffic-lights").then((m) => m.TrafficLights),
  LightArt: () => import("./custom/traffic-lights").then((m) => m.LightArt),
  SetLights: () => import("./kit/set-lights").then((m) => m.SetLights),
  FollowingGapLab: () =>
    import("./custom/following-gap-lab").then((m) => m.FollowingGapLab),
  DeadLights: () => import("./custom/dead-lights").then((m) => m.DeadLights),
  OvertakeScene: () =>
    import("./custom/overtake-scene").then((m) => m.OvertakeScene),
  CrossingScene: () =>
    import("./custom/crossing-scene").then((m) => m.CrossingScene),
  PredictScene: () =>
    import("./custom/street-scene").then((m) => m.PredictScene),
  HazardTap: () => import("./custom/street-scene").then((m) => m.HazardTap),
  Hotspot: () => import("./kit/hotspot").then((m) => m.Hotspot),
  WorkedExample: () =>
    import("./custom/worked-example").then((m) => m.WorkedExample),
  TriangleLab: () => import("./custom/triangle-lab").then((m) => m.TriangleLab),
  CprRhythm: () => import("./custom/cpr-rhythm").then((m) => m.CprRhythm),
  MirrorView: () => import("./custom/mirror-view").then((m) => m.MirrorView),
  HeadlightReach: () =>
    import("./custom/headlight-reach").then((m) => m.HeadlightReach),
  // The board's roundabout, drawn from its own paint and lane maths.
  LaneRoutes: () => import("./kit/lane-routes").then((m) => m.LaneRoutes),
  BoardLanes: () => import("./kit/lane-routes").then((m) => m.LaneRoutes),
  // The board course's blocks (owner, 2026-12-04): the board drawn flat
  // from its own paint, its features, routes and lane network.
  BoardLook: () => import("./board/board-look").then((m) => m.BoardLook),
  BoardFind: () => import("./board/board-find").then((m) => m.BoardFind),
  RoutePlan: () => import("./board/route-plan").then((m) => m.RoutePlan),
  RouteWatch: () => import("./board/route-watch").then((m) => m.RouteWatch),
  // The car's cabin in 3D (chapter 5): its model, yard and controls.
  CabinTour: () => import("./cabin/cabin-tour").then((m) => m.CabinTour),
  CabinFind: () => import("./cabin/cabin-find").then((m) => m.CabinFind),
  // A card stack dragged with framer-motion.
  Swipe: () => import("./kit/swipe").then((m) => m.Swipe),
  // Chips dragged into a gap (dnd-kit, shared with Match).
  FillBlank: () => import("./kit/fill-blank").then((m) => m.FillBlank),
  // Cards dragged into order (dnd-kit, shared with Match).
  Order: () => import("./kit/order").then((m) => m.Order),
  // Its left cards may be signs, which bring the sign chart.
  Match: () => import("./kit/match").then((m) => m.Match),
  FocusQuiz: () => import("./kit/focus-quiz").then((m) => m.FocusQuiz),
  LineArt: () => import("./kit/line-art").then((m) => m.LineArt),
  SignArt: () => import("./kit/sign-art").then((m) => m.SignArt),
  // Signs that talk: each brings the sign chart and the voice clips.
  ListenPick: () => import("./kit/listen-pick").then((m) => m.ListenPick),
  NameIt: () => import("./kit/name-it").then((m) => m.NameIt),
  SignSprint: () => import("./kit/sign-sprint").then((m) => m.SignSprint),
  // The 3D trainer's sign models: brings three, drei and the sign viewer.
  TurnSign: () => import("./kit/turn-sign").then((m) => m.TurnSign),
} satisfies Record<string, () => Promise<Piece>>;

export type LazyTag = keyof typeof LOADERS;

const ready = new Map<LazyTag, Piece>();
const loading = new Map<LazyTag, Promise<Piece>>();

function load(tag: LazyTag): Promise<Piece> {
  let promise = loading.get(tag);
  if (!promise) {
    const pending: Promise<Piece> & { status?: string; value?: Piece } =
      importWithRetry(LOADERS[tag]).then((piece: Piece) => {
        ready.set(tag, piece);
        // React reads these on a thenable: `use()` of a settled one
        // returns at once instead of suspending again.
        pending.status = "fulfilled";
        pending.value = piece;
        return piece;
      });
    promise = pending;
    // A fetch that fails is asked for again the next time it is needed.
    promise.catch(() => loading.delete(tag));
    loading.set(tag, promise);
  }
  return promise;
}

function isLazy(tag: string): tag is LazyTag {
  return Object.hasOwn(LOADERS, tag);
}

/** Fetches the pieces these tags need; resolves when all are here. */
export function preloadTags(tags: readonly string[]): Promise<void> {
  const wanted = tags.filter(isLazy).filter((t) => !ready.has(t));
  if (wanted.length === 0) return Promise.resolve();
  return Promise.all(wanted.map(load)).then(() => undefined);
}

/** Every tag a lesson needs: what it writes, and its blocks' own types. */
export function tagsOf(lesson: Pick<LessonModule, "uses" | "blocks">) {
  return [...(lesson.uses ?? []), ...lesson.blocks.map((b) => b.type)];
}

export function preloadLesson(
  lesson: Pick<LessonModule, "uses" | "blocks">,
): Promise<void> {
  return preloadTags(tagsOf(lesson));
}

/** Are a lesson's pieces all here already (nothing to wait for)? */
export function lessonReady(lesson: Pick<LessonModule, "uses" | "blocks">) {
  return tagsOf(lesson).every((t) => !isLazy(t) || ready.has(t));
}

/**
 * A lesson's chunk and its pieces, ahead of the tap that opens it. Not on
 * a phone saving data or on 2G, and never an error.
 */
export function warmLessonWhole(file: string): void {
  if (linkPrefetch() === "none") return;
  void loadLesson(file)
    .then(preloadLesson)
    .catch(() => {});
}

function lazyPiece(tag: LazyTag): Piece {
  function Lazy(props: Record<string, unknown>) {
    // Always the same hook, ready or not (a render that suspended must
    // call it again when it resumes).
    const Ready = React.use(load(tag));
    return <Ready {...props} />;
  }
  Lazy.displayName = tag;
  return Lazy;
}

/** Each lazy tag as a component a lesson's MDX can be given. */
export const LAZY_PIECES = Object.fromEntries(
  (Object.keys(LOADERS) as LazyTag[]).map((tag) => [tag, lazyPiece(tag)]),
) as Record<LazyTag, Piece>;
