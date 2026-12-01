#!/usr/bin/env node
/**
 * The theory course's celebrations, written as Lottie animations: the
 * stars a lesson earns, the medal of a road test passed, and the confetti
 * of a chapter finished. Each is a small JSON file in
 * `app/components/lesson/lottie/`, played once by `lottie-moment.tsx`.
 *
 * They are authored here, in code, to the rules of Diffusion Studio's
 * text-to-lottie skill (github.com/diffusionstudio/lottie, MIT), read on
 * 2026-12-01:
 * - 60 frames a second; a celebration plays once and settles on a pose
 *   that can stay on screen;
 * - a burst is 20 to 45 frames, eases out, fades, and is tied to the beat
 *   it celebrates (a star landing), never floating free;
 * - repeated pieces are offset from each other (4 to 14 frames), never in
 *   lockstep; only the focal piece gets the strong motion and a small
 *   overshoot;
 * - opacity starts after the movement begins and ends before the settle;
 * - shapes only: no blur, glow, expressions or effects, particles baked to
 *   keyframes, transparent background.
 *
 * Checked in the skill's own player (Skia Skottie) on 2026-12-01, pinned
 * frame by frame, and revised to its review: one accent per beat (a star
 * throws sparks, and only a full three sets off confetti), confetti that
 * is over inside 42 frames, three colours, a first frame that already
 * shows the empty places, and nothing that reaches the edge of the
 * picture.
 *
 * Usage: npm run build:celebrations
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "app", "components", "lesson", "lottie");

const FPS = 60;

// ---- colours (the brand's, as 0 to 1) -----------------------------------------

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const GOLD = hex("#f2b417");
const GOLD_DEEP = hex("#c98a06");
const GREEN = hex("#1e8449");
const RUSH = hex("#e5243b");
const WHITE = hex("#ffffff");
const GREY = hex("#9aa0a8");
/** Confetti is the brand's three, no more. */
const CONFETTI = [GOLD, RUSH, GREEN];

// ---- easing (the skill's anchors, as cubic-bezier) -----------------------------

/** One stretch's curve: lottie-web reads both handles from its first key. */
const curve = (x1, y1, x2, y2) => ({
  o: { x: [x1], y: [y1] },
  i: { x: [x2], y: [y2] },
});
const EASE = {
  entrance: curve(0.2, 0.75, 0.34, 0.94),
  settle: curve(0.0, 0.65, 0.51, 0.99),
  pop: curve(0.2, 0.9, 0.34, 1.12),
  fall: curve(0.6, 0.02, 0.9, 0.5),
  linear: curve(0.33, 0.33, 0.67, 0.67),
};

// ---- small builders ---------------------------------------------------------

const still = (k) => ({ a: 0, k });
/** `keys`: [frame, value, ease?] in order; the ease drives the stretch after it. */
const anim = (keys) => ({
  a: 1,
  k: keys.map(([t, v, ease], n) => {
    const s = Array.isArray(v) ? v : [v];
    return n === keys.length - 1
      ? { t, s }
      : { t, s, ...(ease ?? EASE.settle) };
  }),
});

const fill = (c, o = 100) => ({
  ty: "fl",
  c: still([...c, 1]),
  o: typeof o === "number" ? still(o) : o,
  r: 1,
});
const stroke = (c, w, o = 100) => ({
  ty: "st",
  c: still([...c, 1]),
  o: typeof o === "number" ? still(o) : o,
  w: typeof w === "number" ? still(w) : w,
  lc: 2,
  lj: 2,
});
const groupTransform = (t = {}) => ({
  ty: "tr",
  p: t.p ?? still([0, 0]),
  a: still([0, 0]),
  s: t.s ?? still([100, 100]),
  r: t.r ?? still(0),
  o: t.o ?? still(100),
});
const group = (nm, items, t) => ({
  ty: "gr",
  nm,
  it: [...items, groupTransform(t)],
});

let ind = 0;
const layer = (nm, shapes, ks = {}, op) => ({
  ddd: 0,
  ind: (ind += 1),
  ty: 4,
  nm,
  sr: 1,
  ks: {
    o: ks.o ?? still(100),
    r: ks.r ?? still(0),
    p: ks.p ?? still([0, 0, 0]),
    a: still([0, 0, 0]),
    s: ks.s ?? still([100, 100, 100]),
  },
  ao: 0,
  shapes,
  ip: 0,
  op,
  st: 0,
  bm: 0,
});

const file = (nm, w, h, op, layers) => ({
  v: "5.9.0",
  fr: FPS,
  ip: 0,
  op,
  w,
  h,
  nm,
  ddd: 0,
  assets: [],
  layers,
});

/** The same every build: a small hash, not a random number. */
function rand(seed) {
  let h = Math.imul(seed + 1, 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
const r2 = (n) => Math.round(n * 100) / 100;

// ---- the pieces ---------------------------------------------------------------

const star = (c, size) => [
  {
    ty: "sr",
    sy: 1,
    d: 1,
    pt: still(5),
    p: still([0, 0]),
    r: still(0),
    ir: still(size * 0.46),
    is: still(0),
    or: still(size),
    os: still(0),
    nm: "star",
  },
  { ty: "rd", nm: "soft corners", r: still(size * 0.14) },
  fill(c),
];

/**
 * A ring that goes out from a beat and fades: the burst's first half.
 * 26 frames, easing out.
 */
function ring(nm, x, y, at, c, from, to, op) {
  return layer(
    nm,
    [
      group("ring", [
        {
          ty: "el",
          d: 1,
          p: still([0, 0]),
          s: anim([
            [at, [from, from], EASE.entrance],
            [at + 26, [to, to]],
          ]),
        },
        stroke(
          c,
          anim([
            [at, 7, EASE.entrance],
            [at + 26, 1],
          ]),
          anim([
            [at, 0, EASE.linear],
            [at + 3, 85, EASE.linear],
            [at + 26, 0],
          ]),
        ),
      ]),
    ],
    { p: still([x, y, 0]) },
    op,
  );
}

/**
 * Sparks thrown from a beat: short strokes flying out along their own
 * angle, each a few frames after the last. 24 frames each.
 */
function sparks(nm, x, y, at, c, count, from, to, op, seed) {
  const items = Array.from({ length: count }, (_, n) => {
    const angle = (360 / count) * n + (rand(seed + n) - 0.5) * 16;
    const rad = (angle * Math.PI) / 180;
    const start = at + (n % 4);
    const reach = to * (0.82 + rand(seed + n + 40) * 0.3);
    const p = (d) => [r2(Math.cos(rad) * d), r2(Math.sin(rad) * d)];
    return group(
      `spark ${n + 1}`,
      [
        { ty: "rc", d: 1, p: still([0, 0]), s: still([11, 4]), r: still(2) },
        fill(c),
      ],
      {
        p: anim([
          [start, p(from), EASE.entrance],
          [start + 24, p(reach)],
        ]),
        r: still(r2(angle)),
        s: anim([
          [start, [40, 100], EASE.entrance],
          [start + 8, [100, 100], EASE.settle],
          [start + 24, [30, 60]],
        ]),
        o: anim([
          [start, 0, EASE.linear],
          [start + 2, 100, EASE.linear],
          [start + 14, 100, EASE.settle],
          [start + 24, 0],
        ]),
      },
    );
  });
  return layer(nm, items, { p: still([x, y, 0]) }, op);
}

/**
 * Confetti from one point: each piece goes up and out, slows, and falls,
 * turning as it goes, and is gone inside 42 frames (a burst, not a
 * shower). Sideways and up-and-down are eased apart, so a piece keeps
 * drifting while gravity takes it.
 */
function confetti(x, y, at, count, spread, lift, op, seed) {
  return Array.from({ length: count }, (_, n) => {
    const a = rand(seed + n);
    const b = rand(seed + n + 100);
    const c = rand(seed + n + 200);
    const start = at + Math.floor(a * 6);
    const dx = (a - 0.5) * 2 * spread * (0.45 + b * 0.55);
    const up = lift * (0.5 + c * 0.5);
    const apex = start + 11 + Math.floor(b * 4);
    const end = apex + 18 + Math.floor(c * 5);
    const colour = CONFETTI[n % CONFETTI.length];
    const round = n % 3 === 2;
    const w = 7 + Math.floor(b * 5);
    const turns = (a > 0.5 ? 1 : -1) * (160 + c * 200);
    return layer(
      `confetti ${n + 1}`,
      [
        group("piece", [
          round
            ? { ty: "el", d: 1, p: still([0, 0]), s: still([w, w]) }
            : {
                ty: "rc",
                d: 1,
                p: still([0, 0]),
                s: still([w, w * 0.55]),
                r: still(1.2),
              },
          fill(colour),
        ]),
      ],
      {
        p: {
          s: true,
          x: anim([
            [start, x, EASE.entrance],
            [end, r2(x + dx)],
          ]),
          y: anim([
            [start, y, EASE.entrance],
            [apex, r2(y - up), EASE.fall],
            [end, r2(y - up + lift * 0.62)],
          ]),
        },
        r: anim([
          [start, 0, EASE.linear],
          [end, r2(turns)],
        ]),
        s: anim([
          [start, [0, 0, 100], EASE.pop],
          [start + 6, [100, 100, 100]],
        ]),
        o: anim([
          [start, 0, EASE.linear],
          [start + 2, 100, EASE.linear],
          [end - 10, 100, EASE.settle],
          [end, 0],
        ]),
      },
      op,
    );
  });
}

// ---- stars: what a lesson earns ---------------------------------------------------

/**
 * Three places; `earned` of them fill with a gold star, one after another.
 * Each star lands (a pop, a small overshoot, a settle) and throws sparks
 * as it lands: one accent to a beat. Only a full three sets off confetti,
 * a beat after the third lands and from behind the stars, so the perfect lesson is the one that looks it.
 * The first frame already shows the empty places and the last is the
 * stars themselves, so it can stand on the end card before and after.
 */
function stars(earned) {
  ind = 0;
  const W = 360;
  const H = 220;
  const xs = [84, 180, 276];
  const y = 124;
  const size = 38;
  const first = 6;
  const gap = 10;
  const landings = xs.slice(0, earned).map((_, n) => first + n * gap + 12);
  const last = landings.at(-1) ?? 0;
  const OP = earned === 0 ? 20 : last + (earned === 3 ? 54 : 34);
  const layers = [];

  // Top first: sparks, the stars, the confetti behind them, the places.
  xs.slice(0, earned).forEach((x, n) => {
    layers.push(
      sparks(`sparks ${n + 1}`, x, y, landings[n], GOLD, 8, 32, 58, OP, n * 31),
    );
  });
  xs.slice(0, earned).forEach((x, n) => {
    const t = first + n * gap;
    layers.push(
      layer(
        `star ${n + 1}`,
        [
          group("shine", [
            {
              ty: "el",
              d: 1,
              p: still([-9, -11]),
              s: still([13, 9]),
            },
            fill(WHITE, 55),
          ]),
          group("star", star(GOLD, size)),
          group("edge", star(GOLD_DEEP, size + 3)),
        ],
        {
          p: still([x, y, 0]),
          s: anim([
            [t, [0, 0, 100], EASE.entrance],
            [t + 12, [112, 112, 100], EASE.settle],
            [t + 22, [100, 100, 100]],
          ]),
          r: anim([
            [t, -28, EASE.entrance],
            [t + 18, 0],
          ]),
          o: anim([
            [t + 1, 0, EASE.linear],
            [t + 6, 100],
          ]),
        },
        OP,
      ),
    );
  });
  if (earned === 3) {
    layers.push(...confetti(W / 2, y - 4, last + 8, 22, 150, 84, OP, 7));
  }
  xs.forEach((x, n) => {
    // An empty place: a quiet shape the earned star lands on.
    layers.push(
      layer(
        `place ${n + 1}`,
        [group("place", [...star(GREY, size).slice(0, 2), fill(GREY, 32)])],
        { p: still([x, y, 0]) },
        OP,
      ),
    );
  });
  return file(`Lesson stars (${earned})`, W, H, OP, layers);
}

// ---- medal: a road test passed --------------------------------------------------

/**
 * A green medal lands, a ring goes out from the landing, its tick draws
 * itself, and confetti comes from behind it as the tick completes. It
 * settles on the medal with its tick.
 */
function medal() {
  ind = 0;
  const W = 280;
  const H = 280;
  const OP = 74;
  const cx = W / 2;
  const cy = 140;
  const land = 16;
  const layers = [];
  layers.push(ring("ring", cx, cy, land - 2, GREEN, 96, 210, OP));
  layers.push(
    layer(
      "tick",
      [
        group("tick", [
          {
            ty: "sh",
            d: 1,
            ks: still({
              i: [
                [0, 0],
                [0, 0],
                [0, 0],
              ],
              o: [
                [0, 0],
                [0, 0],
                [0, 0],
              ],
              v: [
                [-24, 2],
                [-8, 18],
                [26, -18],
              ],
              c: false,
            }),
          },
          {
            ty: "tm",
            s: still(0),
            e: anim([
              [land + 4, 0, EASE.entrance],
              [land + 22, 100],
            ]),
            o: still(0),
            m: 1,
          },
          stroke(WHITE, 11),
        ]),
      ],
      {
        p: still([cx, cy, 0]),
        s: anim([
          [land + 20, [100, 100, 100], EASE.entrance],
          [land + 27, [108, 108, 100], EASE.settle],
          [land + 36, [100, 100, 100]],
        ]),
      },
      OP,
    ),
  );
  layers.push(
    layer(
      "medal",
      [
        group("rim", [
          { ty: "el", d: 1, p: still([0, 0]), s: still([104, 104]) },
          stroke(WHITE, 5, 55),
        ]),
        group("face", [
          { ty: "el", d: 1, p: still([0, 0]), s: still([124, 124]) },
          fill(GREEN),
        ]),
        group("edge", [
          { ty: "el", d: 1, p: still([0, 0]), s: still([134, 134]) },
          fill(GOLD),
        ]),
      ],
      {
        p: still([cx, cy, 0]),
        s: anim([
          [2, [0, 0, 100], EASE.entrance],
          [land, [110, 110, 100], EASE.settle],
          [land + 12, [100, 100, 100]],
        ]),
        r: anim([
          [2, -20, EASE.entrance],
          [land + 8, 0],
        ]),
        o: anim([
          [3, 0, EASE.linear],
          [9, 100],
        ]),
      },
      OP,
    ),
  );
  // Behind the medal: it comes out from it, and never covers the tick.
  layers.push(...confetti(cx, cy - 6, land + 12, 22, 112, 92, OP, 11));
  return file("Road test passed", W, H, OP, layers);
}

// ---- confetti: a chapter finished ---------------------------------------------------

/** Two bursts, a beat apart, from low on the picture. It ends empty. */
function chapter() {
  ind = 0;
  const W = 400;
  const H = 400;
  const OP = 60;
  return file("Chapter finished", W, H, OP, [
    ...confetti(W * 0.32, H * 0.6, 2, 24, 150, 170, OP, 3),
    ...confetti(W * 0.68, H * 0.6, 12, 24, 150, 170, OP, 61),
  ]);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const files = {
    "stars-0": stars(0),
    "stars-1": stars(1),
    "stars-2": stars(2),
    "stars-3": stars(3),
    medal: medal(),
    chapter: chapter(),
  };
  let total = 0;
  for (const [name, data] of Object.entries(files)) {
    const json = JSON.stringify(data);
    // The skill's first check: the file is valid JSON with what a player needs.
    const back = JSON.parse(json);
    for (const key of [
      "v",
      "fr",
      "ip",
      "op",
      "w",
      "h",
      "nm",
      "assets",
      "layers",
    ]) {
      if (!(key in back)) throw new Error(`${name}: no ${key}`);
    }
    await writeFile(path.join(OUT_DIR, `${name}.json`), json);
    total += json.length;
    console.log(
      `  ${`${name}.json`.padEnd(14)} ${String(data.layers.length).padStart(3)} layers  ${data.op} frames  ${(json.length / 1024).toFixed(1)} kB`,
    );
  }
  console.log(
    `\n${Object.keys(files).length} files, ${(total / 1024).toFixed(1)} kB in all.`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
