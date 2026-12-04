/**
 * Puts a bucket's baked runs (`npm run scenes:bake`) where `simulate`
 * finds them, before a scene plays. Fetched once per visit (and cached by
 * the service worker for offline). In development a missing or stale file,
 * or `?live=1`, loads the engine instead and works runs out in the page,
 * so a scene can be tuned without baking.
 */
import type { SimResult } from "../sim/drive";
import { hasEngine, installRuns, setEngine } from "../sim/runs";
import { RUN_FILES } from "./runs.gen";

const loaded = new Map<string, Promise<void>>();

/** The baked files, for the server only (the browser's bundle drops this). */
const SERVER_FILES: Record<
  string,
  () => Promise<{ default: Record<string, SimResult> }>
> = import.meta.env.SSR
  ? import.meta.glob<{ default: Record<string, SimResult> }>(
      "/public/assets/lesson/runs/*.json",
    )
  : {};
let engine: Promise<void> | null = null;

function liveWanted(): boolean {
  if (!import.meta.env.DEV) return false;
  if (typeof location === "undefined") return false;
  return new URLSearchParams(location.search).get("live") === "1";
}

/** Loads the physics engine into the page (development and tools only). */
export function loadEngine(): Promise<void> {
  engine ??= import("../sim/engine").then(async (m) => {
    await m.loadRapier();
    setEngine(m.runRapier);
  });
  return engine;
}

export function loadRuns(bucket: string): Promise<void> {
  if (hasEngine()) return Promise.resolve();
  const known = loaded.get(bucket);
  if (known) return known;
  const url = RUN_FILES[bucket];
  if (import.meta.env.SSR) {
    // The server renders a scene's page too: it reads the baked file
    // from disk (the browser fetches it).
    const fromDisk = url
      ? (SERVER_FILES[`/public${url}`]?.() ?? Promise.reject(new Error(url)))
      : Promise.reject(new Error(`No baked runs for "${bucket}"`));
    const work = fromDisk.then((m) => installRuns(m.default));
    loaded.set(bucket, work);
    return work;
  }
  const work =
    !url || liveWanted()
      ? import.meta.env.DEV
        ? loadEngine()
        : Promise.reject(new Error(`No baked runs for "${bucket}"`))
      : fetch(url)
          .then((r) => {
            if (!r.ok) throw new Error(`Could not load ${url}: ${r.status}`);
            return r.json() as Promise<Record<string, SimResult>>;
          })
          .then(installRuns);
  // A failed load may be tried again (a dropped connection).
  loaded.set(
    bucket,
    work.catch((error: unknown) => {
      loaded.delete(bucket);
      throw error;
    }),
  );
  return loaded.get(bucket)!;
}

/** Whether a bucket's runs are in (for a render that must not wait). */
export function runsReady(bucket: string): boolean {
  return hasEngine() || loaded.has(bucket);
}
