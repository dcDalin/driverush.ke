/**
 * The bake: each bucket of `BAKE_LIST` worked out on the live engine and
 * written as one JSON file (`npm run scenes:bake`, `scripts/bake-scenes.ts`).
 * The file's name carries a hash of its contents, so a phone caches it for
 * a year and a changed run is a new file. `runs.test.ts` bakes again and
 * fails when the files are stale.
 */
import { hash, recordRuns } from "../sim/runs";
import { BAKE_LIST } from "./bake-list";

export type Baked = { bucket: string; json: string; hash: string };

export function bakeBucket(bucket: string): Baked {
  const work = BAKE_LIST[bucket];
  if (!work) throw new Error(`No bucket "${bucket}" in the bake list`);
  const runs = recordRuns(work);
  const json = JSON.stringify(runs);
  return { bucket, json, hash: hash(json) };
}

/** Where a bucket's file is served from. */
export const runFile = (bucket: string, h: string) =>
  `/assets/lesson/runs/${bucket}.${h}.json`;
