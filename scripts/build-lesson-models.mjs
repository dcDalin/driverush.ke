#!/usr/bin/env node
/**
 * The models the theory scenes draw in 3D (`app/components/lesson/scene3d/`):
 * Kenney's free kits (CC0; `docs/asset-rights.md`) for people, trees,
 * houses, shops, lamps, cones and barriers, copied from where they were
 * downloaded (`~/Downloads/lesson-assets/<kit>/src`, or `LESSON_ASSETS`)
 * into `public/assets/lesson/models/<kit>/` with each kit's colour sheet,
 * and listed in `app/components/lesson/scene3d/models.gen.ts`. The cars are
 * the board's own (`public/assets/board/cars/`), listed by id and paint.
 *
 *   npm run build:lesson-models
 *
 * The same list as the 2.5D pictures (`scripts/lesson-things.mjs`), so the
 * picture a scene shows while its 3D loads is of the same things.
 */
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { KITS, THINGS } from "./lesson-things.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES =
  process.env.LESSON_ASSETS ??
  path.join(os.homedir(), "Downloads", "lesson-assets");
const OUT = path.join(ROOT, "public", "assets", "lesson", "models");
const LIST = path.join(
  ROOT,
  "app",
  "components",
  "lesson",
  "scene3d",
  "models.gen.ts",
);

const hash = (buf) =>
  createHash("sha256").update(buf).digest("hex").slice(0, 8);

async function main() {
  await rm(OUT, { recursive: true, force: true });
  const kits = new Set();
  const list = {};
  for (const thing of THINGS) {
    if (thing.car) {
      list[thing.name] = {
        car: thing.car,
        paint: thing.paint,
        nose: thing.nose,
      };
      continue;
    }
    const { kit, file } = thing.stage;
    const from = path.join(SOURCES, KITS[kit], file);
    const to = path.join(OUT, kit, file);
    await mkdir(path.dirname(to), { recursive: true });
    await cp(from, to);
    if (!kits.has(kit)) {
      kits.add(kit);
      // The kit's colour sheet, which its models name beside them.
      await cp(
        path.join(SOURCES, KITS[kit], "Textures"),
        path.join(OUT, kit, "Textures"),
        { recursive: true },
      ).catch(() => undefined);
    }
    const v = hash(await readFile(to));
    list[thing.name] = {
      src: `/assets/lesson/models/${kit}/${encodeURIComponent(file)}?v=${v}`,
      tall: thing.tall,
      nose: thing.nose,
      ...(thing.clip ? { clip: thing.clip } : {}),
      ...(thing.recolor ? { recolor: thing.recolor } : {}),
    };
  }
  await mkdir(path.dirname(LIST), { recursive: true });
  await writeFile(
    LIST,
    `/**
 * What the 3D scenes load for each thing that stands up: a board car (its
 * id and paint) or one of Kenney's models, how tall it stands in the
 * scenes' units, which way its model faces, the clip a person plays, and
 * how its colours are turned (leaves green, roofs mabati red). Made by
 * \`npm run build:lesson-models\`: do not edit.
 */
export const MODELS = ${JSON.stringify(list)} as const;

export type ModelName = keyof typeof MODELS;
`,
  );
  console.log(
    `${Object.keys(list).length} things, kits: ${[...kits].join(", ")}`,
  );
}

await main();
