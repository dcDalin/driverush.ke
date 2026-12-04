/**
 * Server-only read and write of the shots placed in `/tools/shots`
 * (`app/lib/board/shots.gen.json`, which `director.ts` reads). The
 * `.server.ts` suffix keeps `node:fs` out of the page; writes are only for
 * the dev server, like the sign mapper's (`road-signs-3d-data.server.ts`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type PlacedShots, readPlaced } from "./director";

const FILE = path.join(process.cwd(), "app", "lib", "board", "shots.gen.json");

/** Writes only in the dev server: never a production build. */
export function canWriteShots(): boolean {
  return import.meta.env.DEV === true && process.env.NODE_ENV !== "production";
}

export function readShots(): PlacedShots {
  try {
    return readPlaced(JSON.parse(readFileSync(FILE, "utf8")));
  } catch {
    return { shots: {} };
  }
}

/** Saves the shots (checked first), and says what was kept. */
export function writeShots(raw: unknown): PlacedShots {
  const shots = readPlaced(raw);
  writeFileSync(FILE, `${JSON.stringify(shots, null, 2)}\n`);
  return shots;
}
