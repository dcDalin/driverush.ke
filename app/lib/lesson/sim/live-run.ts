/**
 * One run of a scene's traffic as it plays: what the physics did so far,
 * written step by step (60 a second) by whoever is driving the bodies (the
 * scene's `<SimWorld>`, or `headless.ts` in a test). The scene draws from
 * it, the judges read it, and a block hears when something happens:
 *
 *  - `tracks` and `poses`: where everyone has been (scene units on the
 *    flat) and the rest of their 3D pose, one sample a step. The arrays are
 *    kept (filled in place), so a cast handed them once sees them grow;
 *  - `crashes`, `closest`, `hardest`, `speeds`: the results so far;
 *  - `flag`: what the run shows ("Crash", "Near miss"), set by the plan's
 *    `judge` the moment it can tell, never before; `moment`: when the
 *    outcome has been seen (the verdict waits for it);
 *  - `seen`: what the last whole take showed, so a replay knows its
 *    moments ahead (the same phone plays the same run the same way).
 *
 * A new take (Watch again, a loop) starts it afresh with `reset()`. Nothing
 * here knows about React or three.js; `subscribe` is for
 * `useSyncExternalStore`, and it is told only when something happens (a
 * flag, a note, the end), never every step.
 */
import {
  type Actor,
  type Crash,
  METRE,
  POSE_STRIDE,
  restHeight,
  type SimInput,
  type SimResult,
} from "./drive";
import { pathAt, pathOf } from "./path";
import type { Key } from "./track";

export type Flag = { text: string; at: number };

export type Closest = { a: string; b: string; gap: number; t: number };

/** What a judge reads: the run so far. */
export type RunSoFar = {
  /** Seconds run so far. */
  readonly t: number;
  /** The run has reached its end. */
  readonly done: boolean;
  readonly seconds: number;
  /** Scene units in a metre. */
  readonly metre: number;
  readonly crashes: readonly Crash[];
  /** The closest any two watched actors came so far, edge to edge (m). */
  readonly closest: Closest | null;
  /**
   * The gap of that closest pass has opened again since (or the run is
   * over): the pass is over, and was a near miss, not the start of a crash.
   */
  readonly closestPassed: boolean;
  readonly hardest: Readonly<Record<string, { brake: number; t: number }>>;
  readonly speeds: Readonly<Record<string, number>>;
  readonly tracks: Readonly<Record<string, readonly Key[]>>;
  /** What the judge said so far. */
  readonly flag: Flag | null;
};

/** A scene's run before it plays: who drives how, and how it is judged. */
export type RunPlan = {
  input: SimInput;
  /**
   * What the run shows, once it can tell (a crash happened, a near miss is
   * over), or null. Asked after every step until it answers.
   */
  judge?: (run: RunSoFar) => Flag | null;
  /**
   * When the outcome has been seen (seconds), once it has, or null: the
   * verdict under a scene waits for it. Left out: the flag's moment, else
   * the end of the run.
   */
  moment?: (run: RunSoFar) => number | null;
};

/**
 * A view of one actor's track and pose, changed as it is written (a scene's
 * own frame). `key` may leave a sample out (null): its pose goes with it.
 * `i` is the sample's index in the run's own tracks.
 */
export type ViewOptions = {
  key?: (key: Key, run: LiveRun, i: number) => Key | null;
  pose?: (
    pose: readonly number[],
    out: number[],
    run: LiveRun,
    i: number,
  ) => void;
  /** A new take: forget anything the view kept. */
  reset?: () => void;
};

type View = {
  id: string;
  options: ViewOptions;
  track: Key[];
  pose: number[];
};

/** A near miss's gap must open this far again past its smallest (m). */
const PASSED_BY = 0.05;

/** The first key and pose of an actor, from where its plan starts it. */
function startOf(actor: Actor): { key: Key; pose: number[] } {
  const at = pathAt(pathOf(actor.path), actor.from ?? 0);
  return {
    key: { t: 0, x: at.x, y: at.y, r: (at.angle * 180) / Math.PI },
    pose: [restHeight(actor.kind), 0, 0, 0, 0, 0],
  };
}

export class LiveRun implements RunSoFar {
  readonly plan: RunPlan;
  readonly input: SimInput;
  readonly seconds: number;
  readonly metre: number;
  readonly ids: readonly string[];
  readonly tracks: Record<string, Key[]> = {};
  readonly poses: Record<string, number[]> = {};
  t = 0;
  done = false;
  crashes: Crash[] = [];
  closest: Closest | null = null;
  closestPassed = false;
  hardest: Record<string, { brake: number; t: number }> = {};
  speeds: Record<string, number> = {};
  flag: Flag | null = null;
  moment: number | null = null;
  /** Things worth a caption that the run found as it went (someone came into sight). */
  notes: Record<string, number> = {};
  /** What the last whole take showed. */
  seen: {
    flag: Flag | null;
    moment: number | null;
    notes: Record<string, number>;
  } | null = null;
  /** Takes started (each `reset`). */
  take = 0;
  /** Bumped whenever something a component shows has changed. */
  version = 0;
  private readonly views = new Map<string, View>();
  /** One sample's pose, before and after a view's `pose`: reused, never kept. */
  private readonly poseIn = new Array<number>(POSE_STRIDE).fill(0);
  private readonly poseOut = new Array<number>(POSE_STRIDE).fill(0);
  private readonly listeners = new Set<() => void>();
  private finished = false;

  constructor(plan: RunPlan) {
    this.plan = plan;
    this.input = plan.input;
    this.seconds = plan.input.seconds;
    this.metre = plan.input.metre ?? METRE;
    this.ids = plan.input.actors.map((a) => a.id);
    for (const id of this.ids) {
      this.tracks[id] = [];
      this.poses[id] = [];
    }
    this.fillStart();
  }

  /** A new take: everything back to its start, the arrays kept. */
  reset() {
    if (this.done) {
      this.seen = { flag: this.flag, moment: this.moment, notes: this.notes };
    }
    this.t = 0;
    this.done = false;
    this.crashes = [];
    this.closest = null;
    this.closestPassed = false;
    this.hardest = {};
    this.speeds = {};
    this.flag = null;
    this.moment = null;
    this.notes = {};
    this.finished = false;
    this.take += 1;
    for (const id of this.ids) {
      this.tracks[id]!.length = 0;
      this.poses[id]!.length = 0;
    }
    for (const view of this.views.values()) {
      view.track.length = 0;
      view.pose.length = 0;
      view.options.reset?.();
    }
    this.fillStart();
    this.emit();
  }

  private fillStart() {
    for (const actor of this.input.actors) {
      const { key, pose } = startOf(actor);
      this.tracks[actor.id]!.push(key);
      this.poses[actor.id]!.push(...pose);
    }
    for (const view of this.views.values()) this.extend(view, 0);
  }

  /**
   * One actor's track and pose as a scene draws them: each key (and pose)
   * passed through `options` as it is written. Asked again under the same
   * `name`, the same arrays come back.
   */
  view(
    name: string,
    id: string,
    options: ViewOptions = {},
  ): { track: Key[]; pose: number[] } {
    const known = this.views.get(name);
    if (known) return known;
    const view: View = { id, options, track: [], pose: [] };
    this.views.set(name, view);
    const n = this.tracks[id]?.length ?? 0;
    for (let i = 0; i < n; i += 1) this.extend(view, i);
    return view;
  }

  private extend(view: View, i: number) {
    const key = this.tracks[view.id]?.[i];
    const raw = this.poses[view.id];
    if (!key || !raw) return;
    const shown = view.options.key ? view.options.key(key, this, i) : key;
    if (!shown) return;
    view.track.push(shown);
    const at = i * POSE_STRIDE;
    if (view.options.pose) {
      const from = this.poseIn;
      const out = this.poseOut;
      for (let n = 0; n < POSE_STRIDE; n += 1) {
        from[n] = raw[at + n]!;
        out[n] = from[n]!;
      }
      view.options.pose(from, out, this, i);
      for (let n = 0; n < POSE_STRIDE; n += 1) view.pose.push(out[n]!);
    } else {
      for (let n = 0; n < POSE_STRIDE; n += 1) view.pose.push(raw[at + n]!);
    }
  }

  /**
   * One step's samples (every actor, at `t`): the tracks and poses grow,
   * the views follow, the judge is asked.
   */
  record(
    t: number,
    samples: ReadonlyMap<string, { key: Key; pose: readonly number[] }>,
  ) {
    this.t = t;
    for (const id of this.ids) {
      const sample = samples.get(id);
      const track = this.tracks[id]!;
      const poses = this.poses[id]!;
      if (sample) {
        // A heading that turns past 180 keeps turning (no jump back).
        const last = track.at(-1);
        let r = sample.key.r ?? 0;
        if (last?.r !== undefined) r += Math.round((last.r - r) / 360) * 360;
        track.push({ ...sample.key, r: Math.round(r * 100) / 100 });
        for (const n of sample.pose) poses.push(n);
      } else {
        // Not driven (yet): where it was.
        const last = track.at(-1)!;
        track.push({ ...last, t });
        const at = poses.length - POSE_STRIDE;
        for (let n = 0; n < POSE_STRIDE; n += 1) poses.push(poses[at + n]!);
      }
    }
    const i = (this.tracks[this.ids[0]!]?.length ?? 1) - 1;
    for (const view of this.views.values()) this.extend(view, i);
    if (t >= this.seconds - 1e-6) this.done = true;
    this.ask();
  }

  /** How close two watched actors are this step (m), as measured by the driver of the bodies. */
  gap(a: string, b: string, gap: number, t: number) {
    const r = Math.round(gap * 100) / 100;
    if (!this.closest || r < this.closest.gap) {
      this.closest = { a, b, gap: r, t: Math.round(t * 100) / 100 };
      this.closestPassed = false;
    } else if (
      !this.closestPassed &&
      this.closest.a === a &&
      this.closest.b === b &&
      gap > this.closest.gap + PASSED_BY
    ) {
      this.closestPassed = true;
    }
  }

  crash(crash: Crash) {
    this.crashes.push(crash);
    this.ask();
  }

  braked(id: string, hardest: { brake: number; t: number }) {
    this.hardest[id] = hardest;
  }

  speed(id: string, v: number) {
    this.speeds[id] = v;
  }

  /** Something found as the run went (a hidden actor came into sight). */
  note(name: string, t: number) {
    if (name in this.notes) return;
    this.notes[name] = t;
    this.emit();
  }

  /** Asks the judge (and when the moment is), and says so if anything is new. */
  private ask() {
    let changed = false;
    if (this.done && !this.closestPassed && this.closest) {
      this.closestPassed = true;
    }
    if (!this.flag && this.plan.judge) {
      const flag = this.plan.judge(this);
      if (flag) {
        this.flag = flag;
        changed = true;
      }
    }
    if (this.moment === null) {
      const moment = this.plan.moment
        ? this.plan.moment(this)
        : this.flag
          ? this.flag.at
          : this.done
            ? this.seconds
            : null;
      if (moment !== null) {
        this.moment = moment;
        changed = true;
      }
    }
    if (this.done && !this.finished) {
      this.finished = true;
      changed = true;
    }
    if (changed) this.emit();
  }

  /** The flag to teach with: this take's, or the last whole take's. */
  knownFlag(): Flag | null {
    return this.flag ?? this.seen?.flag ?? null;
  }

  /** The notes to teach with: this take's, and the last whole take's. */
  knownNotes(): Record<string, number> {
    return { ...this.seen?.notes, ...this.notes };
  }

  /** The run as a plain result (the tests, the authoring script). */
  result(): SimResult {
    return {
      tracks: this.tracks,
      crashes: this.crashes,
      closest: this.closest,
      speeds: this.speeds,
      hardest: this.hardest,
      poses: this.poses,
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  private emit() {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }
}

/** The moment an actor came to rest (its speed under `below` m/s), or null. */
export function restedAt(
  run: RunSoFar,
  id: string,
  options: { after?: number; below?: number } = {},
): number | null {
  const track = run.tracks[id];
  if (!track || track.length < 3) return null;
  const after = options.after ?? 0.3;
  const below = options.below ?? 0.05;
  for (let i = 1; i < track.length; i += 1) {
    const a = track[i - 1]!;
    const b = track[i]!;
    if (b.t <= after) continue;
    const dt = b.t - a.t || 1;
    if (Math.hypot(b.x - a.x, b.y - a.y) / dt < below * run.metre) return b.t;
  }
  return null;
}
