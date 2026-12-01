#!/usr/bin/env node
/**
 * The theory course's celebrations, written as Lottie animations: the
 * stars a lesson earns, the medal of a road test passed, and the confetti
 * of a chapter finished. Each is a small JSON file in
 * `app/components/lesson/lottie/`, played once by `lottie-moment.tsx`.
 *
 * They are authored here, in code, with Diffusion Studio's text-to-lottie
 * skill (github.com/diffusionstudio/lottie, MIT), and checked in its
 * player (Skia Skottie) as well as the app's (lottie-web). What the skill
 * asks, and how each file answers it:
 * - one focal subject, one support layer, one accent system. The stars
 *   are the subject, the empty places the support, and gold sparks the
 *   accent: the one device the family shares. The medal's subject is its
 *   tick. Only the chapter's confetti is an effect on its own, because
 *   there the road under it is the subject;
 * - state feedback is 30 to 75 frames at 60 a second, plays once, and
 *   settles on a pose that can stay on screen; a burst is 20 to 45 frames,
 *   eases out, and is tied to the beat it marks;
 * - only the focal piece gets the strong curve and an overshoot (a
 *   settle-back keyframe); support follows a few frames behind (4 to 14),
 *   from where the beat happened, never in lockstep;
 * - opacity starts after the movement and is done before the settle;
 * - no chrome: no gloss, no inner rings, nothing turning that cannot be
 *   seen to turn;
 * - shapes only, particles baked to keyframes, transparent background.
 *
 * Easing: both handles of a curve (`o` and `i`) go on the keyframe a move
 * STARTS on. lottie-web and Skottie both read them there; with `i` on
 * the destination keyframe (as the skill's spec map says) both fall back
 * to a straight line. Measured in canvaskit-wasm 0.41, 2026-12-01.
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
/**
 * Each colour has one job: gold is earned, green is passed, grey is not
 * yet. Confetti is the brand's three, no more.
 */
const CONFETTI = [GOLD, RUSH, GREEN];

// ---- easing (the skill's anchors, as cubic-bezier) -----------------------------

/** One stretch's curve. Both handles go on the stretch's first keyframe. */
const curve = (x1, y1, x2, y2) => ({
  o: { x: [x1], y: [y1] },
  i: { x: [x2], y: [y2] },
});
/** The skill's anchors, named for what the motion is doing. */
const EASE = {
  /** entrance-sharp: fast in, soft land. */
  entrance: curve(0.2, 0.75, 0.34, 0.94),
  /** settle-soft: a deep ease-out, no bounce. */
  settle: curve(0.0, 0.65, 0.51, 0.99),
  /** expressive-pop: for the focal piece only. */
  pop: curve(0.94, 0.75, 0.34, 0.94),
  /** From exit-accelerate, softened: a piece that gravity takes. */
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
 * Sparks thrown from a beat: short strokes flying out along their own
 * angle and gone in `life` frames. The one accent the stars and the medal
 * share. They are a pattern, not a scatter: every other spark is shorter,
 * leaves two frames later and stops sooner, so the burst reads as long
 * and short rays, never as pieces in lockstep. `arc` is the fan they are
 * thrown into, in degrees (0 is right, -90 is up); `turn` turns the whole
 * burst.
 */
function sparks(nm, x, y, at, c, o, op) {
  const { count, from, to, arc = [0, 360], life = 22, long = 11 } = o;
  const whole = arc[1] - arc[0] >= 360;
  const step = (arc[1] - arc[0]) / (whole ? count : count - 1);
  const items = Array.from({ length: count }, (_, n) => {
    const short = n % 2 === 1;
    const angle = arc[0] + step * n + (o.turn ?? 0);
    const rad = (angle * Math.PI) / 180;
    const start = at + (short ? 2 : 0);
    const reach = short ? from + (to - from) * 0.72 : to;
    const length = short ? Math.round(long * 0.68) : long;
    const p = (d) => [r2(Math.cos(rad) * d), r2(Math.sin(rad) * d)];
    return group(
      `spark ${n + 1}`,
      [
        {
          ty: "rc",
          d: 1,
          p: still([0, 0]),
          s: still([length, 4]),
          r: still(2),
        },
        fill(c),
      ],
      {
        p: anim([
          [start, p(from), EASE.entrance],
          [start + life, p(reach)],
        ]),
        r: still(r2(angle)),
        s: anim([
          [start, [40, 100], EASE.entrance],
          [start + 7, [100, 100], EASE.settle],
          [start + life, [25, 60]],
        ]),
        o: anim([
          [start, 0, EASE.linear],
          [start + 2, 100, EASE.linear],
          [start + life - 9, 100, EASE.linear],
          [start + life, 0],
        ]),
      },
    );
  });
  return layer(nm, items, { p: still([x, y, 0]) }, op);
}

/**
 * Confetti shot from one point into a fan: each piece flies out along
 * its own angle, slows, and falls, turning as it goes, and is gone inside
 * 45 frames (a burst, not a shower). Sideways and up-and-down are eased
 * apart, so a piece keeps drifting while gravity takes it. `arc` is the
 * fan in degrees (-90 is up), `reach` how far a piece flies before it
 * turns over, `drop` how far it falls after.
 */
function confetti(x, y, at, count, o, op, seed) {
  const { arc, reach, drop } = o;
  return Array.from({ length: count }, (_, n) => {
    const a = rand(seed + n);
    const b = rand(seed + n + 100);
    const c = rand(seed + n + 200);
    // Spread evenly over the fan, then nudged: no gaps, no rows.
    const angle =
      arc[0] + ((n + 0.5) / count) * (arc[1] - arc[0]) + (a - 0.5) * 8;
    const rad = (angle * Math.PI) / 180;
    const far = reach[0] + b * (reach[1] - reach[0]);
    const start = at + Math.floor(c * 5);
    const apex = start + 14 + Math.floor(b * 5);
    const end = apex + 17 + Math.floor(a * 6);
    const dx = Math.cos(rad) * far;
    const up = -Math.sin(rad) * far;
    const colour = CONFETTI[n % CONFETTI.length];
    const round = n % 4 === 3;
    const w = 9 + Math.floor(c * 6);
    const turns = (a > 0.5 ? 1 : -1) * (150 + b * 210);
    return layer(
      `confetti ${n + 1}`,
      [
        group("piece", [
          round
            ? { ty: "el", d: 1, p: still([0, 0]), s: still([w * 0.8, w * 0.8]) }
            : {
                ty: "rc",
                d: 1,
                p: still([0, 0]),
                s: still([w, w * 0.5]),
                r: still(1.5),
              },
          fill(colour),
        ]),
      ],
      {
        p: {
          s: true,
          x: anim([
            [start, x, EASE.settle],
            [end, r2(x + dx * 1.12)],
          ]),
          y: anim([
            [start, y, EASE.entrance],
            [apex, r2(y - up), EASE.fall],
            [end, r2(y - up + drop * (0.7 + c * 0.5))],
          ]),
        },
        r: anim([
          [start, 0, EASE.linear],
          [end, r2(turns)],
        ]),
        s: anim([
          [start, [0, 0, 100], EASE.entrance],
          [start + 5, [100, 100, 100]],
        ]),
        o: anim([
          [start, 0, EASE.linear],
          [start + 2, 100, EASE.linear],
          [end - 9, 100, EASE.linear],
          [end, 0],
        ]),
      },
      op,
    );
  });
}

// ---- stars: what a lesson earns ---------------------------------------------------

/**
 * Three places; `earned` of them fill with a gold star, left to right.
 *
 * Subject: the stars. Each pops in to a small overshoot and settles back,
 * turning upright a little after it has grown (the turn follows the
 * growth). Support: the empty places, there from the first frame, so
 * nothing jumps when the animation takes over from the end card's still.
 * Accent: gold sparks, thrown as a star lands.
 *
 * A full three is the one that looks it, with the same pieces and no new
 * ones: the third star lands harder, the other two answer it (second,
 * then first: the beat travels out from where it happened), and each
 * throws a fan of sparks upward, a crown over the row.
 */
function stars(earned) {
  ind = 0;
  const W = 360;
  const H = 220;
  const xs = [84, 180, 276];
  const y = 114;
  const size = 38;
  const first = 4;
  const gap = 9;
  const full = earned === 3;
  const starts = xs.slice(0, earned).map((_, n) => first + n * gap);
  const final = starts.at(-1) ?? 0;
  /** When each star answers the third's landing: the third itself, then out. */
  const answer = (n) => final + 10 + (2 - n) * 4;
  const OP = earned === 0 ? 30 : full ? 74 : final + 44;
  const layers = [];

  // Top first: sparks, the stars, the places.
  xs.slice(0, earned).forEach((x, n) => {
    const last = full && n === 2;
    if (!last) {
      layers.push(
        sparks(
          `landing ${n + 1}`,
          x,
          y,
          starts[n] + 9,
          GOLD,
          { count: 6, from: 42, to: 58, life: 20, long: 10, turn: -90 },
          OP,
        ),
      );
    }
    if (full) {
      layers.push(
        sparks(
          `crown ${n + 1}`,
          x,
          y,
          answer(n) - 1,
          GOLD,
          { count: 5, from: 44, to: 70, arc: [-130, -50], life: 26, long: 13 },
          OP,
        ),
      );
    }
  });
  xs.slice(0, earned).forEach((x, n) => {
    const t = starts[n];
    const last = full && n === 2;
    const scale = [
      [t, [0, 0, 100], EASE.pop],
      [t + 10, last ? [124, 124, 100] : [114, 114, 100], EASE.settle],
      [t + (last ? 24 : 20), [100, 100, 100], EASE.entrance],
    ];
    if (full && !last) {
      const a = answer(n);
      scale.push(
        [a - 6, [100, 100, 100], EASE.entrance],
        [a, [110, 110, 100], EASE.settle],
        [a + 10, [100, 100, 100]],
      );
    }
    layers.push(
      layer(
        `star ${n + 1}`,
        [
          group("star", star(GOLD, size)),
          // A deeper edge: what keeps gold readable on a light card.
          group("edge", star(GOLD_DEEP, size + 2.5)),
        ],
        {
          p: still([x, y, 0]),
          s: anim(scale),
          r: anim([
            [t, -24, EASE.settle],
            [t + 16, 0],
          ]),
          o: anim([
            [t + 1, 0, EASE.linear],
            [t + 5, 100],
          ]),
        },
        OP,
      ),
    );
  });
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
 * Subject: the tick. A green medal with a gold edge pops in and settles;
 * as it reaches full size the tick starts to draw itself (the medal
 * leads, the tick follows), and when the tick completes it gives one
 * small pop. Accent: the family's gold sparks, thrown from the medal's
 * edge on that same beat. It settles on the medal with its tick.
 */
function medal() {
  ind = 0;
  const W = 280;
  const H = 280;
  const OP = 68;
  const cx = W / 2;
  const cy = H / 2;
  const land = 13;
  const drawn = land + 15;
  const layers = [];
  layers.push(
    sparks(
      "sparks",
      cx,
      cy,
      drawn - 1,
      GOLD,
      { count: 12, from: 78, to: 106, life: 24, long: 12, turn: -90 },
      OP,
    ),
  );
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
                [-25, 3],
                [-8, 20],
                [27, -17],
              ],
              c: false,
            }),
          },
          {
            ty: "tm",
            s: still(0),
            e: anim([
              [land - 1, 0, EASE.entrance],
              [drawn, 100],
            ]),
            o: still(0),
            m: 1,
          },
          stroke(WHITE, 12),
        ]),
      ],
      {
        p: still([cx, cy, 0]),
        s: anim([
          [drawn - 2, [100, 100, 100], EASE.entrance],
          [drawn + 5, [112, 112, 100], EASE.settle],
          [drawn + 16, [100, 100, 100]],
        ]),
      },
      OP,
    ),
  );
  layers.push(
    layer(
      "medal",
      [
        group("face", [
          { ty: "el", d: 1, p: still([0, 0]), s: still([124, 124]) },
          fill(GREEN),
        ]),
        group("edge", [
          { ty: "el", d: 1, p: still([0, 0]), s: still([136, 136]) },
          fill(GOLD),
        ]),
      ],
      {
        p: still([cx, cy, 0]),
        s: anim([
          [2, [0, 0, 100], EASE.pop],
          [land, [110, 110, 100], EASE.settle],
          [land + 11, [100, 100, 100]],
        ]),
        o: anim([
          [3, 0, EASE.linear],
          [7, 100],
        ]),
      },
      OP,
    ),
  );
  return file("Road test passed", W, H, OP, layers);
}

// ---- confetti: a chapter finished ---------------------------------------------------

/**
 * The one celebration that is an effect on its own: it plays over the
 * road, and the road (the car at a chapter's end) is the subject. Two
 * bursts of confetti from the bottom corners, aimed up and across each
 * other, the second a beat after the first. It ends empty.
 */
function chapter() {
  ind = 0;
  const W = 400;
  const H = 400;
  const OP = 58;
  const aim = { reach: [150, 290], drop: 70 };
  return file("Chapter finished", W, H, OP, [
    ...confetti(64, 340, 2, 20, { ...aim, arc: [-84, -42] }, OP, 3),
    ...confetti(336, 340, 10, 20, { ...aim, arc: [-138, -96] }, OP, 61),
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
