/**
 * `npm run board:stills`: a still of the real 3D Model Town Board on each
 * of its painted things (`packages/board-core/src/features.ts`), for the popups of
 * the board's words (`<Term>` with `art: { board }`, `<Peek board>`).
 * With the dev server running (`DEV_URL`, default http://localhost:5730)
 * it opens `/tools/board-still?feature=<id>` in Playwright's Chromium,
 * waits for the camera to settle, and writes
 *
 *   public/assets/lesson/board-stills/<id>.<hash>.webp   one still a part
 *   app/lib/lesson/board-stills.gen.ts                   id to file
 *
 * `npm run board:stills -- roundabout stop-line` shoots only those and
 * keeps every other still as it is.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";
import { BOARD_FEATURES } from "@workspace/board-core/features";

import { BOARD_STILLS } from "../app/lib/lesson/board-stills.gen";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const root = join(import.meta.dirname, "..");
const out = join(root, "public/assets/lesson/board-stills");
const gen = join(root, "app/lib/lesson/board-stills.gen.ts");
/** Keep in step with WIDTH and HEIGHT in `app/routes/tools/board-still.tsx`. */
const SIZE = { width: 640, height: 480 };

const hashOf = (b: Buffer) =>
  createHash("sha256").update(b).digest("hex").slice(0, 10);

/** A PNG screenshot to WebP (cwebp), light enough for a phone. */
function toWebp(png: Buffer): Buffer {
  const scratch = mkdtempSync(join(tmpdir(), "board-still-"));
  try {
    writeFileSync(join(scratch, "in.png"), png);
    execFileSync(
      "cwebp",
      ["-q", "72", join(scratch, "in.png"), "-o", join(scratch, "out.webp")],
      { stdio: "ignore" },
    );
    return readFileSync(join(scratch, "out.webp"));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function main() {
  const only = process.argv.slice(2);
  const features = BOARD_FEATURES.filter(
    (f) => !only.length || only.includes(f.id),
  );
  mkdirSync(out, { recursive: true });
  const kept: Record<string, string> = only.length ? { ...BOARD_STILLS } : {};
  if (!only.length) {
    for (const f of readdirSync(out)) rmSync(join(out, f));
  }
  const browser = await chromium.launch({
    // The real GPU (on a Mac, Metal; elsewhere set SCENE_GL=swiftshader).
    args:
      process.env.SCENE_GL === "swiftshader"
        ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        : ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
  });
  try {
    const page = await browser.newPage({ viewport: SIZE });
    for (const feature of features) {
      await page.goto(`${DEV_URL}/tools/board-still?feature=${feature.id}`, {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      await page.waitForFunction(
        () => (window as Window & { boardReady?: boolean }).boardReady === true,
        undefined,
        { timeout: 180_000 },
      );
      const png = await page.screenshot({ type: "png" });
      const webp = toWebp(png);
      const file = `${feature.id}.${hashOf(webp)}.webp`;
      if (only.length) {
        const old = kept[feature.id]?.split("/").at(-1);
        if (old) rmSync(join(out, old), { force: true });
      }
      writeFileSync(join(out, file), webp);
      kept[feature.id] = `/assets/lesson/board-stills/${file}`;
      console.log(`${feature.id}: ${(webp.length / 1024).toFixed(0)} KB`);
    }
  } finally {
    await browser.close();
  }
  const lines = Object.keys(kept)
    .sort()
    .map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(kept[id])},`);
  writeFileSync(
    gen,
    `// Written by \`npm run board:stills\`. Do not edit.\n\n/** A still of the 3D board on each painted part, by its id in \`features.ts\`. */\nexport const BOARD_STILLS: Readonly<Record<string, string>> = {\n${lines.join("\n")}\n};\n`,
  );
}

await main();
