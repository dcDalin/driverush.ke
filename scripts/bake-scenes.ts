/**
 * `npm run scenes:bake`: works out every run the theory scenes can play
 * (`app/lib/lesson/world/bake-list.ts`) on the physics engine and writes
 *
 *   public/assets/lesson/runs/<bucket>.<hash>.json   one file a bucket
 *   app/lib/lesson/world/runs.gen.ts                 bucket to file
 *
 * Run it after changing a scene, an actor or the physics, and commit both.
 * `runs.test.ts` fails until you do.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { loadRapier, runRapier } from "../app/lib/lesson/sim/engine";
import { setEngine } from "../app/lib/lesson/sim/runs";
import { bakeBucket, runFile } from "../app/lib/lesson/world/bake";
import { BAKE_LIST } from "../app/lib/lesson/world/bake-list";

const root = join(import.meta.dirname, "..");
const dir = join(root, "public/assets/lesson/runs");

await loadRapier();
setEngine(runRapier);

mkdirSync(dir, { recursive: true });
for (const file of readdirSync(dir)) rmSync(join(dir, file));

const files: Record<string, string> = {};
let bytes = 0;
for (const bucket of Object.keys(BAKE_LIST).sort()) {
  const baked = bakeBucket(bucket);
  const url = runFile(bucket, baked.hash);
  writeFileSync(join(root, "public", url), baked.json);
  files[bucket] = url;
  bytes += baked.json.length;
}

const lines = Object.entries(files).map(
  ([bucket, url]) => `  ${JSON.stringify(bucket)}: ${JSON.stringify(url)},`,
);
writeFileSync(
  join(root, "app/lib/lesson/world/runs.gen.ts"),
  `// Written by \`npm run scenes:bake\`. Do not edit.\n\nexport const RUN_FILES: Readonly<Record<string, string>> = {\n${lines.join("\n")}\n};\n`,
);
console.log(
  `Baked ${Object.keys(files).length} buckets, ${(bytes / 1024).toFixed(0)} KB.`,
);
