/**
 * The cabin's recorded sounds (chapter 5's labs), cut and packed for the
 * phone: each a short mono MP3 in public/assets/lesson/cabin/sounds/,
 * named by its content, listed in app/lib/lesson/cabin/cabin-sounds.gen.ts
 * for `playCabin` (`~/lib/lesson/cabin/cabin-sounds`).
 *
 * Every source is CC0 (docs/asset-rights.md, The car's cabin):
 * - BigSoundBank's Citroen C3 session, recorded inside the car by Joseph
 *   Sardin and Axeline T.: the indicator relay (#3110), the handbrake
 *   pulled (#3100) and released (#3104), the seat belt in (#1506) and out
 *   (#1507).
 * - Freesound (each CC0 on its page; the site's HQ previews): a stalk's
 *   click (Mihacappy #874251), a manual's shift (conicity #697837, a Lotus
 *   Elise), an automatic's selector (greatsoundstube #629324), a gearbox
 *   grinding (Mihacappy #880981), a Skoda Fabia's horn (innov8_Music
 *   #871628), a clutch pedal (j1987 #123016).
 *
 * The downloads are not in the repository:
 *   ~/Downloads/cabin/sounds/{bigsoundbank,freesound}/
 *
 * Needs ffmpeg. Run: npm run build:cabin-sounds
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const FROM = path.join(os.homedir(), "Downloads", "cabin", "sounds");
const OUT = path.join(ROOT, "public", "assets", "lesson", "cabin", "sounds");
const GEN = path.join(
  ROOT,
  "app",
  "lib",
  "lesson",
  "cabin",
  "cabin-sounds.gen.ts",
);

/**
 * Each sound: its file, where to cut (seconds) and how loud against the
 * others (dB). Times found by the onsets in each recording.
 */
const SOUNDS = {
  // The relay closing (the lamp on) and opening, each cut from the loop.
  tick: { file: "bigsoundbank/3110.wav", from: 1.212, length: 0.3, gain: 0 },
  tock: { file: "bigsoundbank/3110.wav", from: 1.612, length: 0.3, gain: 0 },
  click: { file: "freesound/stalk-click_874251.mp3", gain: -4 },
  ratchet: { file: "bigsoundbank/3100.wav", gain: -2 },
  release: { file: "bigsoundbank/3104.wav", gain: -2 },
  clunk: {
    file: "freesound/shifts-lotus_697837.mp3",
    from: 3.68,
    length: 0.5,
    gain: 2,
  },
  select: {
    file: "freesound/gear-select_629324.mp3",
    from: 0.3,
    length: 0.55,
    gain: 6,
  },
  grind: { file: "freesound/grind_880981.mp3", length: 1.2, gain: -6 },
  horn: {
    file: "freesound/horn-fabia_871628.mp3",
    from: 0.3,
    length: 0.7,
    gain: -10,
  },
  clutch: { file: "freesound/clutch_123016.mp3", length: 0.6, gain: -6 },
  beltIn: { file: "bigsoundbank/1506.wav", gain: 0 },
  beltOut: { file: "bigsoundbank/1507.wav", gain: 0 },
};

mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) rmSync(path.join(OUT, old));
const files = {};
for (const [name, s] of Object.entries(SOUNDS)) {
  const source = path.join(FROM, s.file);
  if (!existsSync(source))
    throw new Error(`Missing ${source}: download it first`);
  const tmp = path.join(os.tmpdir(), `cabin-${name}.mp3`);
  const cut = [
    ...(s.from !== undefined ? ["-ss", String(s.from)] : []),
    ...(s.length !== undefined ? ["-t", String(s.length)] : []),
  ];
  // Mono, a short fade at each end so a cut does not click, trailing
  // silence trimmed, then made louder or softer to sit with the others.
  const fadeOut = Math.max(0.02, (s.length ?? 1) - 0.04);
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    ...cut,
    "-i",
    source,
    "-ac",
    "1",
    "-ar",
    "44100",
    "-af",
    [
      "afade=t=in:d=0.004",
      `afade=t=out:st=${fadeOut}:d=0.04`,
      "areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse",
      `volume=${s.gain}dB`,
    ].join(","),
    "-b:a",
    "64k",
    tmp,
  ]);
  const bytes = readFileSync(tmp);
  rmSync(tmp);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  const file = `${name}.${hash}.mp3`;
  writeFileSync(path.join(OUT, file), bytes);
  files[name] = `/assets/lesson/cabin/sounds/${file}`;
  console.log(name.padEnd(8), `${(bytes.length / 1024).toFixed(1)} KB`);
}
writeFileSync(
  GEN,
  `// Written by scripts/build-cabin-sounds.mjs (npm run build:cabin-sounds). Do not edit.

/** The cabin's recorded sounds (CC0; docs/asset-rights.md). */
export const CABIN_SOUND_FILES = ${JSON.stringify(files, null, 2)} as const;
`,
);
// Written as the repository's Prettier would (`npm run format:check`).
execFileSync("npx", ["prettier", "--write", GEN], { stdio: "ignore" });
console.log(`Wrote ${path.relative(ROOT, GEN)}`);
