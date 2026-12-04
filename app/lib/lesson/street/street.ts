/**
 * Street scenes: a scene written as data, played by the physics
 * (`sim/drive.ts`) and drawn on the scenes' stage (`street-scene.tsx`).
 * Two blocks play them:
 *
 * - `<PredictScene scene>`: the story plays up to its `freeze` moment and
 *   holds there; the learner predicts what happens next (or picks what to
 *   do), then watches the rest. "What happens next?" is the best evidenced
 *   hazard training there is (Crundall's occlusion test; the Dutch theory
 *   exam since 2025).
 * - `<HazardTap scene>`: the learner taps when they would slow down. The
 *   clip they tap on (`tapRun`) has a calm lead-in before the window opens
 *   and your car never brakes in it (its braking would give the answer
 *   away); the story, braking and all, plays after the verdict.
 *
 * Every scene is one street, the size of the crossing scene's: 400 by 170
 * units at `METRE` units a metre (about 40 m of road), a two-way road from
 * y 40 to 130 with raised pavements. Kenya keeps left: your lane is the
 * upper one (y 62), heading right; the oncoming lane is y 108, heading
 * left. Paths may leave the road (a side road, a stage, the pavement).
 *
 * A story's actors are the physics' own (`Actor`). For a scene with
 * `outcomes` (what you do), each outcome changes only what happens after
 * the freeze (a `brakeAt`, a `then`, a stop that starts `after` it), so
 * every run is the same up to the freeze and the play carries on from the
 * held picture without a jump (`street.test.ts` holds every scene to that).
 *
 * Runs are played live (`streetPlan`, a `LiveRun` on the scene's stage) and
 * judged as they play: what a run shows is said when it happens.
 */
import type { Key, Track } from "~/lib/lesson/sim/track";

import { type Actor, kindSize, METRE } from "../sim/drive";
import { closePass, firstCrash } from "../sim/judge";
import type { LiveRun, RunPlan, RunSoFar } from "../sim/live-run";

export const STREET = {
  width: 400,
  height: 170,
  road: { top: 40, bottom: 130, middle: 85 },
  /** Lane middles: yours (heading right) and the oncoming one. */
  lane: { yours: 62, oncoming: 108 },
  /** The pavements' far edges. */
  pavement: { far: 26, near: 144 },
  metre: METRE,
} as const;

/** km/h to the physics' m/s. */
export const kmh = (n: number) => Math.round((n / 3.6) * 100) / 100;

/** A straight path along your lane, from off the left to off the right. */
export const YOUR_LANE = [
  { x: -400, y: STREET.lane.yours },
  { x: 1400, y: STREET.lane.yours },
] as const;
/** The oncoming lane, from off the right to off the left. */
export const ONCOMING = [
  { x: 1400, y: STREET.lane.oncoming },
  { x: -400, y: STREET.lane.oncoming },
] as const;
/** Along YOUR_LANE, for the middle of something at x. */
export const alongYours = (x: number) => x + 400;
/** Along ONCOMING, for the middle of something at x. */
export const alongOncoming = (x: number) => 1400 - x;

/** How an actor is drawn. Vehicles pick a picture; people walk or stand. */
export type Look =
  | {
      vehicle:
        | "you"
        | "car-silver"
        | "car-white"
        | "car-blue"
        | "car-grey"
        | "car-red"
        | "matatu"
        | "lorry"
        | "pickup";
    }
  | { boda: true }
  | { person: "child" | "man" | "woman" | "woman2" }
  /** A football (drawn by hand): rolls, cannot be hit. */
  | { ball: true }
  /** A cow (drawn by hand). */
  | { cow: true };

export type StreetActor = Actor & {
  look: Look;
  /** A marker over its head: the one to watch (after the answer). */
  mark?: boolean;
};

export type StreetLayout = {
  /** The line down the middle of the road. */
  centre?: "broken" | "solid" | "none";
  /** A zebra crossing: its left edge and width (units). */
  zebra?: { x: number; width: number };
  /** A side road off your side (far) or the oncoming side (near): its middle x and width. */
  /** A side road joining: `x` is its middle, `width` across it. */
  sideRoad?: { x: number; width: number; side: "far" | "near" };
  /** A matatu stage on the far pavement: where it starts and ends (x). */
  stage?: { from: number; to: number };
  /** A school sign: children about. */
  school?: { x: number };
};

export type StreetProp = {
  name:
    | "tree-large"
    | "tree-small"
    | "tree-round"
    | "tree-palm"
    | "tree-oak"
    | "bush"
    | "lamp"
    | "shop"
    | "house-a"
    | "house-b"
    | "block-a"
    | "block-b"
    | "woman-stand"
    | "man-stand"
    | "woman2-stand"
    | "cone"
    | "fence";
  x: number;
  y: number;
  heading?: number;
};

export type StreetScene = {
  /** What the picture shows, for a screen reader. */
  label: string;
  layout: StreetLayout;
  /** Standing things: trees, lamps, shops, onlookers. */
  props?: readonly StreetProp[];
  /** The light, when it is not day: dusk dims the whole picture. */
  light?: "dusk";
  /** The story: every actor, as it is before anything is decided. */
  actors: readonly StreetActor[];
  /** How long the story runs (seconds). */
  seconds: number;
  /** When the picture holds for a prediction (seconds). */
  freeze?: number;
  /**
   * What you may do, for a scene where the learner decides: each changes
   * actors (by id) from the freeze on. The story's own run is the first.
   */
  outcomes?: Record<
    string,
    { seconds?: number; change: Record<string, Partial<Actor>> }
  >;
  /**
   * For `<HazardTap>`: who the hazard is, and the window (seconds) in which
   * a tap counts: from when it first shows it could become one, to the
   * last moment slowing would still help.
   */
  hazard?: { actor: string; from: number; to: number };
  /**
   * Actors drawn only once the driver could see them: until a straight
   * line from your car reaches them past every vehicle, they are not shown
   * (the child behind the matatu). The answer's replay shows everyone.
   */
  hidden?: readonly string[];
  /** Words over the picture at a moment of the run, when it says nothing else. */
  flags?: Record<string, { text: string; at: number }>;
  /** How the scene teaches (`SceneTeach`): what to watch, moments, guides. */
  teach?: SceneTeach;
  /**
   * Indicators: a vehicle's lamps on one side blinking from `from` to `to`
   * (seconds of the story). Only in the outcomes named (`""` the story),
   * or in every run when `in` is left out. A look, not the physics: it
   * changes no run.
   */
  signals?: readonly StreetSignal[];
};

export type StreetSignal = {
  actor: string;
  side: "left" | "right";
  from: number;
  to: number;
  in?: readonly string[];
};

/** A vehicle's indicators in one run (the story, `null`, or an outcome). */
export function signalsFor(
  scene: StreetScene,
  outcome: string | null,
): Record<string, StreetSignal[]> {
  const out: Record<string, StreetSignal[]> = {};
  for (const s of scene.signals ?? []) {
    if (s.in && !s.in.includes(outcome ?? "")) continue;
    (out[s.actor] ??= []).push(s);
  }
  return out;
}

/**
 * A guide drawn on the road while the scene teaches (after the answer):
 *
 *  - `gap`: the space between a car (`behind`) and the one it follows
 *    (`ahead`), drawn on the tar with its time in seconds, as it changes;
 *  - `spot`: a place on the road ringed, with its words ("Stop here");
 *  - `zone`: an area shaded, with its words ("Blind spot").
 *
 * Places are in the scene's units; times in seconds of the story.
 */
export type TeachGuide =
  | { kind: "gap"; behind: string; ahead: string; from: number; to: number }
  | {
      kind: "spot";
      x: number;
      y: number;
      text: string;
      from: number;
      to: number;
    }
  | {
      kind: "zone";
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      from: number;
      to: number;
    };

/**
 * How a scene teaches, written by a teacher: what to watch before it plays,
 * the moments that matter (slowed down and captioned on who matters, after
 * the answer), and guides drawn on the road.
 */
export type SceneTeach = {
  /**
   * Where to look before it plays ("Keep your eyes on the matatu"): shown
   * on a prediction (`<PredictScene>`), never on a tap test, where finding
   * it is the test.
   */
  watch?: string;
  /** Seconds of the story; `actor` is ringed; `text` is a few words. */
  moments: readonly { at: number; actor?: string; text: string }[];
  guides?: readonly TeachGuide[];
};

/** The actors of a scene for one outcome (or the story, `null`). */
export function actorsFor(
  scene: StreetScene,
  outcome: string | null,
): StreetActor[] {
  const change = outcome ? scene.outcomes?.[outcome]?.change : undefined;
  return scene.actors.map((a) =>
    change?.[a.id] ? { ...a, ...change[a.id] } : a,
  );
}

/** How long one run of a scene lasts (seconds). */
export function streetSeconds(scene: StreetScene, outcome: string | null) {
  return (
    (outcome ? scene.outcomes?.[outcome]?.seconds : undefined) ?? scene.seconds
  );
}

/** What a street run shows, as it plays: a crash, a near miss, or the scene's own words. */
export function streetFlag(
  scene: StreetScene,
  outcome: string | null,
  run: RunSoFar,
): { text: string; at: number } | null {
  const crash = firstCrash(run);
  if (crash) {
    return {
      text: crash.a === "you" || crash.b === "you" ? "Crash" : "Crash ahead",
      at: crash.t,
    };
  }
  const close = closePass(run);
  if (close && (outcome || !scene.freeze || close.t > scene.freeze)) {
    return { text: "Near miss", at: close.t };
  }
  const said = scene.flags?.[outcome ?? ""];
  return said && run.t >= said.at ? said : null;
}

/**
 * One run of a scene (the story, `null`, or an outcome), to play live:
 * `until` plays only its start (a prediction's lead, to the freeze).
 */
export function streetPlan(
  scene: StreetScene,
  outcome: string | null,
  options: { until?: number; quiet?: boolean } = {},
): RunPlan {
  const actors = actorsFor(scene, outcome);
  const full = streetSeconds(scene, outcome);
  const seconds = Math.min(full, options.until ?? full);
  const hasYou = actors.some((a) => a.id === "you");
  // How close you came to anyone who moves (a parked car is passed close by
  // on purpose, and a ball is not someone).
  const watched = actors.filter(
    (a) =>
      a.id !== "you" &&
      !("ball" in a.look) &&
      (a.cruise > 0 || (a.speed ?? 0) > 0),
  );
  const moment = Math.min(full, (scene.freeze ?? 0) + 2);
  return {
    input: {
      actors,
      seconds,
      watch: hasYou ? watched.map((a) => ["you", a.id] as const) : undefined,
    },
    judge: options.quiet ? undefined : (run) => streetFlag(scene, outcome, run),
    // The verdict waits for what the run shows, or two seconds past the
    // freeze when it shows nothing.
    moment: (run) =>
      run.flag?.at ?? (run.t >= moment || run.done ? moment : null),
  };
}

/** A track cut at `t`: everything up to it, and where it is then. */
export function cutAt(track: Track, t: number): Track {
  const before = track.filter((k) => k.t < t);
  const after = track.find((k) => k.t >= t);
  const last = after ?? track.at(-1);
  return last ? [...before, { ...last, t }] : before;
}

/** Every outcome a scene can play, the story first. */
export function outcomesOf(scene: StreetScene): (string | null)[] {
  return [null, ...Object.keys(scene.outcomes ?? {})];
}

/**
 * How a tap run scores (`<HazardTap>`), as the UK's hazard perception
 * test does: the first tap inside the window counts, the sooner the
 * better, in five bands (100, 80, 60, 40, 20). One tap before the window
 * is forgiven (the learner saw the clue early: what the lessons teach);
 * two or more before it is guessing, and too early. After it is too late.
 * Three taps inside two seconds is tapping to catch the window, and
 * scores nothing.
 */
export const TAP_SPAM = { taps: 3, within: 2 } as const;

export type TapVerdict = {
  score: number;
  /** The tap that counted (the first in the window, else the first). */
  first: number | null;
  /** Taps before the window opened. */
  early?: number;
  kind: "hit" | "early" | "late" | "none" | "spam";
};

export function tapScore(
  taps: readonly number[],
  window: { from: number; to: number },
): TapVerdict {
  const sorted = [...taps].sort((a, b) => a - b);
  const first = sorted[0] ?? null;
  const spam = sorted.some(
    (t, i) =>
      i >= TAP_SPAM.taps - 1 &&
      t - sorted[i - (TAP_SPAM.taps - 1)]! <= TAP_SPAM.within,
  );
  if (spam) return { score: 0, first, kind: "spam" };
  if (first === null) return { score: 0, first, kind: "none" };
  const early = sorted.filter((t) => t < window.from).length;
  const hit = sorted.find((t) => t >= window.from && t <= window.to);
  if (early > 1 || (early === 1 && hit === undefined)) {
    return { score: 0, first, kind: "early", early };
  }
  if (hit === undefined) return { score: 0, first, kind: "late", early };
  const band = Math.min(
    4,
    Math.floor(((hit - window.from) / (window.to - window.from || 1)) * 5),
  );
  return { score: 100 - band * 20, first: hit, kind: "hit", early };
}

// ---- the clip a learner taps on ---------------------------------------------

/** Seconds of calm before a hazard window may open. */
export const LEAD_IN = 3;

const later = (t: number | undefined, by: number) =>
  t === undefined ? undefined : t + by;

/** One actor's settings, `by` seconds later. */
function shiftTimes<A extends Partial<Actor>>(a: A, by: number): A {
  return {
    ...a,
    ...(a.waitFor !== undefined ? { waitFor: a.waitFor + by } : {}),
    ...(a.enters !== undefined ? { enters: a.enters + by } : {}),
    ...(a.then ? { then: { ...a.then, t: a.then.t + by } } : {}),
    ...(a.brakeAt ? { brakeAt: { ...a.brakeAt, t: a.brakeAt.t + by } } : {}),
    ...(a.stops
      ? {
          stops: a.stops.map((stop) => ({
            ...stop,
            after: later(stop.after, by),
            until: later(stop.until, by),
          })),
        }
      : {}),
  };
}

/**
 * The scene `lead` seconds longer at the start, everything else as it was:
 * what moves at the start comes from further back along its path (the
 * path drawn on backwards where it must), what stands still stands that
 * much longer, and every moment (the window, the freeze) is that much later.
 */
export function withLeadIn(scene: StreetScene, lead: number): StreetScene {
  if (lead <= 0) return scene;
  // How far each actor's path was drawn on backwards, for an outcome that
  // swaps the path (it is drawn on the same way).
  const extended = new Map<string, number>();
  const extendPath = (
    path: StreetActor["path"],
    extend: number,
  ): StreetActor["path"] => {
    const [p0, p1] = path;
    if (!p0 || !p1 || extend <= 0) return path;
    const len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    return [
      {
        x: p0.x - ((p1.x - p0.x) / len) * extend,
        y: p0.y - ((p1.y - p0.y) / len) * extend,
      },
      ...path,
    ];
  };
  const actors = scene.actors.map((a): StreetActor => {
    const moving =
      (a.speed ?? 0) > 0 && a.waitFor === undefined && a.enters === undefined;
    // It looks and reacts from the story's start, as it did before.
    const timed = { ...shiftTimes(a, lead), wakes: (a.wakes ?? 0) + lead };
    if (!moving) {
      // Standing at the start, and setting off at once: it waits instead.
      return a.cruise > 0 && a.waitFor === undefined && a.enters === undefined
        ? { ...timed, waitFor: lead }
        : timed;
    }
    const back = (a.speed ?? 0) * lead * METRE;
    const from = a.from ?? 0;
    const extend = Math.max(0, back - from) + 20;
    if (a.path.length < 2) return timed;
    extended.set(a.id, extend);
    return {
      ...timed,
      path: extendPath(a.path, extend),
      from: from + extend - back,
      stops: timed.stops?.map((stop) => ({ ...stop, at: stop.at + extend })),
    };
  });
  const shift = <T extends { at: number }>(x: T) => ({ ...x, at: x.at + lead });
  return {
    ...scene,
    actors,
    seconds: scene.seconds + lead,
    freeze: later(scene.freeze, lead),
    hazard: scene.hazard && {
      ...scene.hazard,
      from: scene.hazard.from + lead,
      to: scene.hazard.to + lead,
    },
    flags:
      scene.flags &&
      Object.fromEntries(
        Object.entries(scene.flags).map(([k, f]) => [k, shift(f)]),
      ),
    signals: scene.signals?.map((s) => ({
      ...s,
      from: s.from + lead,
      to: s.to + lead,
    })),
    teach: scene.teach && {
      ...scene.teach,
      moments: scene.teach.moments.map(shift),
      guides: scene.teach.guides?.map((g) => ({
        ...g,
        from: g.from + lead,
        to: g.to + lead,
      })),
    },
    outcomes:
      scene.outcomes &&
      Object.fromEntries(
        Object.entries(scene.outcomes).map(([k, o]) => [
          k,
          {
            ...o,
            seconds: later(o.seconds, lead),
            change: Object.fromEntries(
              Object.entries(o.change).map(([id, c]) => {
                const shifted = shiftTimes(c, lead);
                const extend = extended.get(id) ?? 0;
                if (extend <= 0) return [id, shifted];
                return [
                  id,
                  {
                    ...shifted,
                    ...(c.path ? { path: extendPath(c.path, extend) } : {}),
                    ...(shifted.stops
                      ? {
                          stops: shifted.stops.map((stop) => ({
                            ...stop,
                            at: stop.at + extend,
                          })),
                        }
                      : {}),
                  },
                ];
              }),
            ),
          },
        ]),
      ),
  };
}

const ledScenes = new Map<string, { name: string; scene: StreetScene }>();

/**
 * A scene as `<PredictScene>` plays it: led in so its freeze comes no
 * sooner than `LEAD_IN` (the learner sees calm motion before the clue, not
 * a picture that stops as it starts). Its runs are cached under the
 * returned name.
 */
export function predictScene(
  name: string,
  scene: StreetScene,
): { name: string; scene: StreetScene } {
  const known = ledScenes.get(name);
  if (known) return known;
  const lead = Math.max(0, LEAD_IN - (scene.freeze ?? 0));
  const led =
    lead > 0
      ? { name: `${name}:predict`, scene: withLeadIn(scene, lead) }
      : { name, scene };
  ledScenes.set(name, led);
  return led;
}

/** How long after the window closes the tap clip runs on. */
const TAP_AFTER = 1;

export type TapClip = {
  /** The scene as tapped on: the lead-in added, your car not braking. */
  scene: StreetScene;
  /** Its run, to play live: it ends a moment after the window closes. */
  plan: RunPlan;
  /** The longest it plays (seconds). */
  seconds: number;
  window: { from: number; to: number };
  /** Seconds added before the story (`withLeadIn`). */
  lead: number;
};

const clips = new Map<string, TapClip>();

/** Closer than this to anyone (m), the tap clip ends: just before a hit. */
const ABOUT_TO_HIT = 0.6;

/**
 * The clip a learner taps on: the scene with a calm lead-in (its window
 * opens no sooner than `LEAD_IN`), and your car driving on as if nobody
 * had seen anything (no braking, no easing off, not slowing for what is
 * in front). It ends a moment after the window closes, or just before
 * anything is hit, whichever is first (`plan.moment`, as it plays): what
 * happens is the story's, after.
 */
export function tapRun(name: string, scene: StreetScene): TapClip {
  const known = clips.get(name);
  if (known) return known;
  const hazard = scene.hazard;
  if (!hazard) throw new Error(`Street scene "${name}" has no hazard window`);
  const lead = Math.max(0, LEAD_IN - hazard.from);
  const led = withLeadIn(scene, lead);
  const you = led.actors.find((a) => a.id === "you");
  const easesOff = you?.then && you.then.cruise < you.cruise;
  const tapping: StreetScene = {
    ...led,
    actors: led.actors.map((a) =>
      a.id === "you"
        ? {
            ...a,
            brakeAt: undefined,
            then: easesOff ? undefined : a.then,
            // A stop asked for on a timetable is a reaction too.
            stops: a.stops?.filter((stop) => stop.after === undefined),
            looks: false,
          }
        : a,
    ),
    outcomes: undefined,
    flags: undefined,
  };
  const window = led.hazard!;
  const seconds = Math.min(tapping.seconds, window.to + TAP_AFTER);
  const base = streetPlan(tapping, null, { until: seconds, quiet: true });
  const clip: TapClip = {
    scene: tapping,
    plan: {
      ...base,
      moment: (run) => {
        const close = run.closest;
        if (close && close.gap < ABOUT_TO_HIT) return close.t;
        if (run.crashes[0]) return run.crashes[0].t;
        return run.done ? run.seconds : null;
      },
    },
    seconds,
    window,
    lead,
  };
  clips.set(name, clip);
  return clip;
}

// ---- what the driver can see ------------------------------------------------

const BLOCKERS = new Set(["car", "matatu", "lorry"]);
/** How far past its footprint a tall vehicle hides someone (m, both ends). */
const TALL_REACH = 1.4;

/** Whether the segment a to b passes through a vehicle's box. */
function blocked(
  a: { x: number; y: number },
  b: { x: number; y: number },
  box: { x: number; y: number; r: number; half: { l: number; w: number } },
): boolean {
  const th = (-box.r * Math.PI) / 180;
  const local = (p: { x: number; y: number }) => {
    const dx = p.x - box.x;
    const dy = p.y - box.y;
    return {
      x: dx * Math.cos(th) - dy * Math.sin(th),
      y: dx * Math.sin(th) + dy * Math.cos(th),
    };
  };
  const p = local(a);
  const q = local(b);
  let t0 = 0;
  let t1 = 1;
  for (const [s, d, h] of [
    [p.x, q.x - p.x, box.half.l],
    [p.y, q.y - p.y, box.half.w],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (s < -h || s > h) return false;
      continue;
    }
    let u0 = (-h - s) / d;
    let u1 = (h - s) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0);
    t1 = Math.min(t1, u1);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Whether the driver (your car, at `eye`) can see `them` past every other
 * vehicle at one sample of a run (index `i` of its tracks).
 */
function inSight(
  scene: StreetScene,
  run: RunSoFar,
  id: string,
  them: Key,
  i: number,
): boolean {
  const you = run.tracks.you;
  const eye = you?.[i] ?? you?.at(-1);
  if (!eye) return true;
  return !scene.actors.some((v) => {
    if (v.id === "you" || v.id === id || !BLOCKERS.has(v.kind)) return false;
    const at = run.tracks[v.id]?.[i];
    if (!at) return false;
    const size = kindSize(v.kind);
    // Taller than the driver's eye, it hides a step past its corners.
    const reach = v.kind === "car" ? 0 : TALL_REACH;
    return blocked(eye, them, {
      x: at.x,
      y: at.y,
      r: at.r ?? 0,
      half: {
        l: ((size.length + reach) * METRE) / 2,
        w: ((size.breadth + reach) * METRE) / 2,
      },
    });
  });
}

/**
 * The scene's `hidden` actors as the driver sees them, live: each drawn
 * only from the first moment a line from your car reaches it past every
 * vehicle, looking no sooner than `after` (a clip's lead-in, when your car
 * is still far back down the road). The moment is noted on the run
 * (`seen:<id>`), for the caption that teaches it.
 */
export function sightViews(
  scene: StreetScene,
  run: LiveRun,
  after = 0,
): Record<string, Track> {
  const out: Record<string, Track> = {};
  for (const id of scene.hidden ?? []) {
    if (!run.tracks[id]) continue;
    let seen: number | null = null;
    out[id] = run.view(`sight:${id}:${after}`, id, {
      key: (key, r, i) => {
        if (seen === null && key.t >= after && inSight(scene, r, id, key, i)) {
          seen = key.t;
          r.note(`seen:${id}`, key.t);
        }
        return { ...key, o: seen === null ? 0 : 1 };
      },
      reset: () => {
        seen = null;
      },
    }).track;
  }
  return out;
}
