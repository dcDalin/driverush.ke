/**
 * Where a run comes from. Every run is keyed by its inputs (rounded, so a
 * last-digit difference between browsers' maths never misses), and comes
 * from one of:
 *
 *  - the baked runs a scene loaded (`installRuns`, from the files
 *    `npm run scenes:bake` writes): the learner's phone, always;
 *  - the engine, where one is installed (`setEngine`: Node for the bake
 *    and the tests, the authoring tools in the browser).
 *
 * A run asked for that is neither baked nor computable is a bug (a scene
 * not in the bake's list, `world/bake-list.ts`): `MissingRun` is thrown and
 * the scene falls back to its still pictures.
 */
import type { SimInput, SimResult } from "./drive";

type Engine = (input: SimInput) => SimResult;

let engine: Engine | null = null;
const store = new Map<string, SimResult>();
/** While baking: the runs a bucket asked for, by key. */
let recording: Map<string, SimResult> | null = null;

export class MissingRun extends Error {
  constructor(readonly key: string) {
    super(`No baked run for ${key}: is its scene in the bake list?`);
    this.name = "MissingRun";
  }
}

export function setEngine(run: Engine | null) {
  engine = run;
}

export function hasEngine(): boolean {
  return engine !== null;
}

/** Puts baked runs (key to result) where `simulate` finds them. */
export function installRuns(runs: Readonly<Record<string, SimResult>>) {
  for (const [key, run] of Object.entries(runs)) store.set(key, run);
}

/** Forgets every remembered run (tests, the tools' live mode). */
export function forgetRuns() {
  store.clear();
}

/**
 * Collects the runs `work` asks for (the bake): returns them by key.
 * Already-remembered runs are collected too.
 */
export function recordRuns(work: () => void): Record<string, SimResult> {
  const out = new Map<string, SimResult>();
  const before = recording;
  recording = out;
  try {
    work();
  } finally {
    recording = before;
  }
  return Object.fromEntries(
    [...out.entries()].sort(([a], [b]) => (a < b ? -1 : 1)),
  );
}

export function runOf(input: SimInput): SimResult {
  const key = keyOf(input);
  let run = store.get(key);
  if (!run) {
    if (!engine) throw new MissingRun(key);
    run = engine(input);
    store.set(key, run);
  }
  recording?.set(key, run);
  // Each caller gets its own copy: scenes cut and shift what they get.
  return structuredClone(run);
}

/** A run's key: a hash of its inputs with every number rounded to 1e-6. */
export function keyOf(input: SimInput): string {
  const text = JSON.stringify(input, (_k, v: unknown) => {
    if (typeof v !== "number") return v;
    if (!Number.isFinite(v)) return String(v);
    const r = Math.round(v * 1e6) / 1e6;
    return Object.is(r, -0) ? 0 : r;
  });
  return hash(text);
}

/** FNV-1a, two lanes of 32 bits, as 13 base-36 digits. */
export function hash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 15;
  }
  const hi = (a >>> 0).toString(36).padStart(7, "0");
  const lo = (b >>> 0).toString(36).padStart(7, "0");
  return (hi + lo).slice(0, 13);
}
