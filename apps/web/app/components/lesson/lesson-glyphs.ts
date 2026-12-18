/**
 * The theory lessons' glyphs on the course page: bold duotone pictures, one
 * per lesson, in its chapter's hue (owner 2026-12-03). A course-only tier
 * beside the house icons (`@workspace/ui/components/icons/icons`), drawn here by hand.
 * See them all at `/tools/lesson-icons`.
 *
 * The standard every glyph keeps, so the set reads as one family:
 * - A 24 grid shown at 40px. Everything inside 2 to 22.
 * - Optical size: a round subject 20 across, a square 18, a tall one 16 by
 *   20, a wide one 20 by 16.
 * - Fills only, never a line: two layers, `soft` (the backdrop or the big
 *   silhouette, the light tone) and `main` (the subject, the strong tone).
 *   Detail is cut out of a shape as a hole, never painted on in white.
 * - Shapes in one path join by the nonzero rule: the helpers below draw a
 *   shape clockwise, and a hole (`hole: true`) the other way round. A hole
 *   must sit inside one shape only; where it cannot (a wheel's hub over a
 *   car's body), give the layer a list of paths, each drawn on its own.
 * - Corners: 2 outside, 1 inside. The smallest detail and the smallest gap
 *   are 1.5.
 * - Shared parts (a car from above and side on, a matatu, a person, a
 *   traffic light) are drawn once below and reused, so every car in the
 *   course is the same car.
 */
import type { THEORY_COURSE } from "~/content/theory/course";

type Course = typeof THEORY_COURSE;
export type LessonId = Course["chapters"][number]["lessons"][number]["id"];
export type ChapterId = Course["chapters"][number]["id"];

/** One path, or several each filled on its own. */
export type Layer = string | readonly string[];

export type Glyph = {
  /** The backdrop or big silhouette, in the chapter's light tone. */
  soft: Layer;
  /** The subject, in the chapter's strong tone. */
  main: Layer;
};

// ---------------------------------------------------------------- helpers

type P = readonly [number, number];

const f = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};
const pt = (x: number, y: number) => `${f(x)} ${f(y)}`;
const rad = (deg: number) => (deg * Math.PI) / 180;

type Opts = { hole?: boolean };

/** A circle; `hole` winds it the other way, to cut it out of a shape. */
export function circle(cx: number, cy: number, r: number, o: Opts = {}) {
  const s = o.hole ? 0 : 1;
  return `M${pt(cx - r, cy)}A${f(r)} ${f(r)} 0 1 ${s} ${pt(cx + r, cy)}A${f(r)} ${f(r)} 0 1 ${s} ${pt(cx - r, cy)}Z`;
}

/**
 * A rounded rectangle centred on (cx, cy), turned by `angle` degrees
 * clockwise. `hole` winds it the other way.
 */
export function box(
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number,
  o: Opts & { angle?: number } = {},
) {
  const a = rad(o.angle ?? 0);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const at = (x: number, y: number) =>
    pt(cx + x * cos - y * sin, cy + x * sin + y * cos);
  const W = w / 2;
  const H = h / 2;
  const R = Math.min(r, W, H);
  const sides: [number, number, number, number][] = [
    [-W + R, -H, W - R, -H],
    [W, -H + R, W, H - R],
    [W - R, H, -W + R, H],
    [-W, H - R, -W, -H + R],
  ];
  const run = o.hole
    ? sides.map(([x1, y1, x0, y0]) => [x0, y0, x1, y1] as const).reverse()
    : sides;
  const sweep = o.hole ? 0 : 1;
  let d = `M${at(run[0]![0], run[0]![1])}`;
  run.forEach(([, , x1, y1], i) => {
    d += `L${at(x1, y1)}`;
    const next = run[(i + 1) % 4]!;
    d += R > 0 ? `A${f(R)} ${f(R)} 0 0 ${sweep} ${at(next[0], next[1])}` : "";
  });
  return `${d}Z`;
}

/**
 * A polygon with its corners rounded by `r`, wound the right way whatever
 * order its points come in.
 */
export function poly(pts: readonly P[], o: Opts & { r?: number } = {}) {
  let area = 0;
  pts.forEach(([x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    area += x0 * y1 - x1 * y0;
  });
  const list = area > 0 === !o.hole ? [...pts] : [...pts].reverse();
  const r = o.r ?? 0;
  if (r <= 0) return `M${list.map(([x, y]) => pt(x, y)).join("L")}Z`;
  const n = list.length;
  const toward = (a: P, b: P) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.min(r, len / 2) / len;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] as const;
  };
  let d = "";
  list.forEach((p, i) => {
    const before = toward(p, list[(i + n - 1) % n]!);
    const after = toward(p, list[(i + 1) % n]!);
    d += `${i === 0 ? "M" : "L"}${pt(...before)}Q${pt(...p)} ${pt(...after)}`;
  });
  return `${d}Z`;
}

/** A regular polygon of `n` corners, the first at `rot` degrees. */
function ring(n: number, cx: number, cy: number, R: number, rot = -90) {
  return Array.from({ length: n }, (_, i) =>
    polar(cx, cy, R, rot + (360 / n) * i),
  );
}

/** A line `w` thick through the points, with round ends and joints. */
export function thick(points: readonly P[], w: number) {
  let d = "";
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const len = Math.hypot(x1 - x0, y1 - y0) + w;
    const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    d += box((x0 + x1) / 2, (y0 + y1) / 2, len, w, w / 2, { angle });
  }
  return d;
}

/** A star of `n` points. */
export function star(cx: number, cy: number, ro: number, ri: number, n = 5) {
  const pts: P[] = [];
  for (let i = 0; i < n * 2; i++) {
    pts.push(polar(cx, cy, i % 2 ? ri : ro, -90 + (180 / n) * i));
  }
  return poly(pts, { r: 0.4 });
}

/** A point on a circle, 0 degrees at 3 o'clock, going clockwise. */
function polar(cx: number, cy: number, r: number, deg: number): P {
  return [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];
}

/**
 * A thick arc round (cx, cy) between radii `r0` and `r1`, clockwise from
 * `from` to `to` degrees, ending in an arrowhead when `head` is given (how
 * far the head reaches past the band on each side).
 */
export function arcBand(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  from: number,
  to: number,
  head?: number,
) {
  const large = to - from > 180 ? 1 : 0;
  let d = `M${pt(...polar(cx, cy, r1, from))}A${f(r1)} ${f(r1)} 0 ${large} 1 ${pt(...polar(cx, cy, r1, to))}`;
  if (head) {
    const mid = (r0 + r1) / 2;
    const tipDeg = to + (((r1 - r0) / 2 + head) / mid) * (180 / Math.PI);
    d += `L${pt(...polar(cx, cy, r1 + head, to))}`;
    d += `L${pt(...polar(cx, cy, mid, tipDeg))}`;
    d += `L${pt(...polar(cx, cy, r0 - head, to))}`;
  }
  d += `L${pt(...polar(cx, cy, r0, to))}A${f(r0)} ${f(r0)} 0 ${large} 0 ${pt(...polar(cx, cy, r0, from))}Z`;
  return d;
}

/** A drop: a circle drawn out to a point at (tx, ty). */
export function drop(
  cx: number,
  cy: number,
  r: number,
  tx: number,
  ty: number,
) {
  const d = Math.hypot(tx - cx, ty - cy);
  const base = (Math.atan2(ty - cy, tx - cx) * 180) / Math.PI;
  const alpha = (Math.acos(r / d) * 180) / Math.PI;
  return `M${pt(tx, ty)}L${pt(...polar(cx, cy, r, base + alpha))}A${f(r)} ${f(r)} 0 1 1 ${pt(...polar(cx, cy, r, base - alpha))}Z`;
}

/** A pin: a drop pointing down to (cx, tipY), its centre cut out. */
export function pin(cx: number, cy: number, r: number, tipY: number) {
  return drop(cx, cy, r, cx, tipY) + circle(cx, cy, r * 0.42, { hole: true });
}

/** A crescent: circle 1 with circle 2 bitten out of it. */
export function crescent([x1, y1]: P, r1: number, [x2, y2]: P, r2: number) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(r1 * r1 - a * a);
  const mx = x1 + (a * (x2 - x1)) / d;
  const my = y1 + (a * (y2 - y1)) / d;
  const ux = -(y2 - y1) / d;
  const uy = (x2 - x1) / d;
  const p: P = [mx + h * ux, my + h * uy];
  const q: P = [mx - h * ux, my - h * uy];
  return `M${pt(...p)}A${f(r1)} ${f(r1)} 0 1 1 ${pt(...q)}A${f(r2)} ${f(r2)} 0 0 0 ${pt(...p)}Z`;
}

/** Moves and scales a path of absolute M, L, Q, A and Z commands. */
function place(d: string, dx: number, dy: number, s: number) {
  return d.replace(/([MLQA])([^MLQAZ]*)/g, (_, cmd: string, args: string) => {
    const n = args
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const xy = (i: number) => pt(n[i]! * s + dx, n[i + 1]! * s + dy);
    if (cmd === "A") {
      return `A${f(n[0]! * s)} ${f(n[1]! * s)} ${n[2]} ${n[3]} ${n[4]} ${xy(5)}`;
    }
    if (cmd === "Q") return `Q${xy(0)} ${xy(2)}`;
    return `${cmd}${xy(0)}`;
  });
}

// ---------------------------------------------------------- shared parts

/**
 * The course's car seen from above, nose up, centred on (cx, cy): 5.5 by
 * 9.5 at `s` 1, with its windscreen and rear window cut out.
 */
export function carTop(cx: number, cy: number, angle = 0, s = 1) {
  const a = rad(angle);
  const at = (dx: number, dy: number) =>
    [
      cx + (dx * Math.cos(a) - dy * Math.sin(a)) * s,
      cy + (dx * Math.sin(a) + dy * Math.cos(a)) * s,
    ] as const;
  return (
    box(cx, cy, 5.5 * s, 9.5 * s, 2 * s, { angle }) +
    box(...at(0, -1.6), 3.5 * s, 2 * s, 0.75 * s, { angle, hole: true }) +
    box(...at(0, 2.6), 3.5 * s, 1.5 * s, 0.75 * s, { angle, hole: true })
  );
}

/** The car side on, facing right: 20 long at `s` 1, wheels on `ground`. */
const CAR_SIDE =
  "M2 14Q2 12 4 11.75L6 11.5L8.5 8Q9 7.5 9.75 7.5L14.25 7.5Q15 7.5 15.5 8L18 11.25L20.5 12Q22 12.5 22 14L22 16.5Q22 17.25 21.25 17.25L20.5 17.25A3.5 3.5 0 0 0 13.5 17.25L10.5 17.25A3.5 3.5 0 0 0 3.5 17.25L2.75 17.25Q2 17.25 2 16.5Z";
export function carSide(cx: number, ground: number, s = 1) {
  const dx = cx - 12 * s;
  const dy = ground - 20 * s;
  const m = (x: number, y: number): P => [x * s + dx, y * s + dy];
  const body =
    place(CAR_SIDE, dx, dy, s) +
    poly([m(7.25, 11.25), m(9.25, 8.75), m(11.25, 8.75), m(11.25, 11.25)], {
      hole: true,
      r: 0.5 * s,
    }) +
    poly([m(12.75, 11.25), m(12.75, 8.75), m(14.5, 8.75), m(16.5, 11.25)], {
      hole: true,
      r: 0.5 * s,
    });
  const wheels = [7, 17].map(
    (x) =>
      circle(...m(x, 17.25), 2.75 * s) +
      circle(...m(x, 17.25), 1.1 * s, { hole: true }),
  );
  return [body, ...wheels];
}

/**
 * A matatu side on, facing right, wheels on `ground`: a boxy minibus with
 * three side windows, a raked windscreen and its stripe along the side.
 */
const VAN_SIDE =
  "M2 9Q2 7 4 7L14.5 7Q15.5 7 16 7.75L17.75 11.5Q18 12 18 12.75L18 17.25Q18 18 17.25 18L16.75 18A2.75 2.75 0 0 0 11.25 18L8.25 18A2.75 2.75 0 0 0 2.75 18Q2 18 2 17.25Z";
export function van(cx: number, ground: number, s = 1) {
  const dx = cx - 10 * s;
  const dy = ground - 20 * s;
  const m = (x: number, y: number): P => [x * s + dx, y * s + dy];
  const body =
    place(VAN_SIDE, dx, dy, s) +
    [4.75, 8.5, 12.25]
      .map((x) => box(...m(x, 9.75), 3 * s, 2.5 * s, 0.5 * s, { hole: true }))
      .join("") +
    poly([m(14.75, 8.25), m(16.5, 11.75), m(14.75, 11.75)], {
      hole: true,
      r: 0.4 * s,
    });
  const stripe = box(...m(10, 14), 16 * s, 1.75 * s, 0);
  const wheels = [5.5, 14].map(
    (x) =>
      circle(...m(x, 18), 2.25 * s) +
      circle(...m(x, 18), 0.9 * s, { hole: true }),
  );
  return { body, stripe, wheels };
}

/**
 * A spanner's open end: a round head `r` across with a jaw `w` wide cut
 * into it, the jaw facing `angle` degrees.
 */
export function openJaw(
  cx: number,
  cy: number,
  r: number,
  w: number,
  angle: number,
) {
  const a = rad(angle);
  const at = (x: number, y: number): P => [
    cx + x * Math.cos(a) - y * Math.sin(a),
    cy + x * Math.sin(a) + y * Math.cos(a),
  ];
  const h = w / 2;
  const xe = Math.sqrt(r * r - h * h);
  const d = 0.25;
  return (
    `M${pt(...at(xe, h))}A${f(r)} ${f(r)} 0 1 1 ${pt(...at(xe, -h))}` +
    `L${pt(...at(d, -h))}A${f(h)} ${f(h)} 0 0 0 ${pt(...at(d, h))}Z`
  );
}

/** A person's head and shoulders, the shoulders' foot on `foot`. */
export function bust(cx: number, headY: number, foot: number, scale = 1) {
  const r = 3 * scale;
  const top = headY + r + 1.5 * scale;
  const w = 7.5 * scale;
  return `${circle(cx, headY, r)}M${pt(cx - w, foot)}L${pt(cx - w, top + w)}A${f(w)} ${f(w)} 0 0 1 ${pt(cx + w, top + w)}L${pt(cx + w, foot)}Z`;
}

/** A standing person, `h` tall from the top of the head at (cx, top). */
export function person(cx: number, top: number, h = 19) {
  const s = h / 19;
  return (
    circle(cx, top + 2.25 * s, 2.25 * s) +
    box(cx, top + 9 * s, 5.5 * s, 8 * s, 2.5 * s) +
    box(cx - 1.25 * s, top + 15 * s, 2.25 * s, 8 * s, 1.1 * s) +
    box(cx + 1.25 * s, top + 15 * s, 2.25 * s, 8 * s, 1.1 * s)
  );
}

/** A traffic light's housing; lamps top to bottom at LAMPS. */
const HOUSING = box(12, 12, 11, 20, 3);
const LAMPS = [6.75, 12, 17.25] as const;
const lampRing = (y: number) =>
  circle(12, y, 3) + circle(12, y, 1.5, { hole: true });

/** A triangle sign's corners, point up. */
const TRI: readonly P[] = [
  [12, 2.75],
  [21.75, 19.75],
  [2.25, 19.75],
];
const towards = (pts: readonly P[], k: number): P[] => {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
};

// ----------------------------------------------------------------- hues

/**
 * Each chapter's hue (an OKLCH angle). Neighbours sit far apart, and none
 * is near rush red (about 25) or done green (about 145), so "next" and
 * "done" still stand out.
 */
export const CHAPTER_HUES = {
  "reading-the-road": 55,
  "signs-and-signals": 250,
  "model-town-board": 90,
  "what-happens-next": 300,
  "drivers-seat": 185,
  "talking-to-the-road": 340,
  "junctions-and-overtaking": 225,
  "speed-and-space": 70,
  "you-the-driver": 275,
  "bad-conditions": 205,
  "your-car": 110,
  "at-a-crash": 320,
  "licence-and-test": 262,
} as const satisfies Record<ChapterId, number>;

export function chapterHue(chapterId: string): number {
  return (CHAPTER_HUES as Record<string, number>)[chapterId] ?? 250;
}

// ---------------------------------------------------------------- glyphs

/** An arrow up a lane. */
const laneArrow = (x: number) =>
  box(x, 15.5, 2.5, 9, 1.25) +
  poly(
    [
      [x, 3.5],
      [x + 3.25, 8.5],
      [x - 3.25, 8.5],
    ],
    { r: 0.6 },
  );

const giveWayBig: P[] = [
  [2.25, 3.5],
  [21.75, 3.5],
  [12, 21],
];
/** A plus: two bars `t` thick crossing at (cx, cy), each arm `a` long. */
function plus(cx: number, cy: number, a: number, t: number): P[] {
  const h = t / 2;
  return [
    [cx - h, cy - a],
    [cx + h, cy - a],
    [cx + h, cy - h],
    [cx + a, cy - h],
    [cx + a, cy + h],
    [cx + h, cy + h],
    [cx + h, cy + a],
    [cx - h, cy + a],
    [cx - h, cy + h],
    [cx - a, cy + h],
    [cx - a, cy - h],
    [cx - h, cy - h],
  ];
}
const matatu = van(10, 20, 1);
const matatuLow = van(10, 21.5, 0.85);
/** The vehicle a red ring keeps out, small enough to sit inside it. */
const kept = van(12, 15.5, 0.5);

export const LESSON_GLYPHS = {
  // 1 Reading the road
  "stop-or-give-way": {
    soft: poly(
      [
        [9.5, 12.5],
        [22, 12.5],
        [15.75, 22],
      ],
      { r: 1.5 },
    ),
    main:
      poly(ring(8, 10, 10, 8, -112.5), { r: 1 }) +
      box(10, 10, 9, 2.5, 0.75, { hole: true }),
  },
  "red-amber-green": {
    soft: HOUSING,
    main: circle(12, LAMPS[0], 3) + lampRing(LAMPS[1]) + lampRing(LAMPS[2]),
  },
  "lights-are-dead": {
    soft: HOUSING,
    main: [
      lampRing(LAMPS[0]) + lampRing(LAMPS[1]) + lampRing(LAMPS[2]),
      box(12, 12, 2.5, 26, 1.25, { angle: -40 }),
    ],
  },
  "keep-left-and-lines": {
    soft:
      box(12, 12, 19, 20, 2.5) +
      [4.75, 10.75, 16.75]
        .map((y) => box(15.25, y, 1.5, 3.5, 0.75, { hole: true }))
        .join(""),
    main:
      box(7.5, 15, 3, 10, 1.25) +
      poly(
        [
          [7.5, 3.25],
          [12, 9],
          [3, 9],
        ],
        { r: 0.75 },
      ),
  },
  "crossings-and-kerbs": {
    soft:
      box(4.25, 12, 4, 20, 1.5) +
      [6.5, 12, 17.5]
        .map((y) => box(4.25, y, 1.75, 2.5, 0.5, { hole: true }))
        .join(""),
    main: [3.75, 9.25, 14.75, 20.25].map((y) => box(15, y, 13, 3, 1)).join(""),
  },

  // 2 Signs and signals
  "sign-shapes": {
    soft: circle(7, 16.75, 4.75) + box(17, 16.75, 9, 9, 1.75),
    main: poly(
      [
        [12, 2],
        [17.5, 10.75],
        [6.5, 10.75],
      ],
      { r: 1.25 },
    ),
  },
  "must-and-must-not": {
    soft: circle(17, 12, 3.25),
    main: [
      circle(7, 12, 5) +
        poly(
          [
            [7, 8.75],
            [9.5, 11.5],
            [7.75, 11.5],
            [7.75, 15],
            [6.25, 15],
            [6.25, 11.5],
            [4.5, 11.5],
          ],
          { hole: true, r: 0.3 },
        ),
      circle(17, 12, 5) +
        circle(17, 12, 3.25, { hole: true }) +
        box(17, 12, 1.75, 8, 0.6, { angle: -45 }),
    ],
  },
  // A red ring keeping a lorry out: the picture is who may not pass.
  "who-may-pass": {
    soft: kept.body,
    main: [
      circle(12, 12, 10) + circle(12, 12, 7, { hole: true }),
      kept.stripe,
      ...kept.wheels,
      box(12, 12, 1.75, 15, 0.6, { angle: 45 }),
    ],
  },
  "warning-signs": {
    soft: poly(towards(TRI, 0.58), { r: 0.75 }),
    main:
      poly(TRI, { r: 2 }) +
      poly(towards(TRI, 0.58), { hole: true, r: 0.75 }) +
      box(12, 12.5, 2, 4.5, 1) +
      circle(12, 16.4, 1.1),
  },
  // A triangle drawing the road itself: a run of bends ahead.
  "road-ahead": {
    soft: poly(towards(TRI, 0.58), { r: 0.75 }),
    main: [
      poly(TRI, { r: 2 }) + poly(towards(TRI, 0.58), { hole: true, r: 0.75 }),
      thick(
        [
          [10.25, 17.25],
          [10.25, 14.5],
          [13.75, 12.25],
          [13.75, 9.25],
        ],
        1.9,
      ),
    ],
  },
  "information-signs": {
    soft:
      poly(
        [
          [12, 3],
          [18.75, 3],
          [21.75, 6.25],
          [18.75, 9.5],
          [12, 9.5],
        ],
        { r: 1 },
      ) +
      poly(
        [
          [12, 11],
          [5.25, 11],
          [2.25, 14.25],
          [5.25, 17.5],
          [12, 17.5],
        ],
        { r: 1 },
      ),
    main: box(12, 12.5, 2.75, 19, 1.25),
  },
  // An advance direction sign: its board, and on it the roundabout drawn
  // with its exits, the way ahead an arrow.
  "finding-your-way": {
    soft: box(12, 12, 18, 18, 2),
    main: [
      circle(12, 13, 4.25) + circle(12, 13, 2, { hole: true }),
      box(12, 7, 2, 5, 0.75) +
        poly(
          [
            [12, 3],
            [15.25, 6.25],
            [8.75, 6.25],
          ],
          { r: 0.5 },
        ),
      box(12, 19, 2, 4, 0.75),
      box(6.25, 13, 4, 2, 0.75),
      box(17.75, 13, 4, 2, 0.75),
    ],
  },
  "who-wins": {
    soft:
      box(19.5, 15.75, 4.5, 11.5, 1.5) +
      [12.25, 15.75, 19.25]
        .map((y) => circle(19.5, y, 1.1, { hole: true }))
        .join(""),
    main: `${
      box(9.25, 4.5, 6, 2.5, 1) +
      box(9.75, 6, 7.25, 1.5, 0.75) +
      circle(9.25, 8.75, 2.4)
    }M3 22L3 16.5A6 6 0 0 1 15 16.5L15 22Z${thick(
      [
        [13.25, 14],
        [16, 10.5],
        [16, 6.75],
      ],
      2.5,
    )}${box(16, 4.25, 3.25, 4, 1.5)}`,
  },
  "arms-and-lights": {
    soft:
      poly(
        [
          [2, 22],
          [2, 12],
          [4.5, 7],
          [12.5, 7],
          [15.5, 12],
          [21, 13],
          [22, 14.5],
          [22, 22],
        ],
        { r: 1.5 },
      ) +
      poly(
        [
          [3.75, 12],
          [5.75, 8.5],
          [11.75, 8.5],
          [13.75, 12],
        ],
        { hole: true, r: 0.6 },
      ),
    main: [
      `${circle(
        7.75,
        10.25,
        1.75,
      )}M5 12L5 11.9A2.75 1.6 0 0 1 10.5 11.9L10.5 12Z`,
      thick(
        [
          [10.5, 11.75],
          [17.75, 11.75],
          [17.75, 7.5],
        ],
        2.25,
      ) + box(17.75, 5, 3.75, 4.5, 1.75),
    ],
  },

  // 3 The model town board
  "board-features": {
    soft:
      box(10.5, 10.5, 17, 17, 2.5) +
      poly(plus(10.5, 10.5, 7, 3), { hole: true, r: 0.5 }),
    main:
      thick(
        [
          [12.25, 12.25],
          [20.75, 20.75],
        ],
        2.5,
      ) + circle(11.5, 11.5, 2.25),
  },
  "lanes-and-angles": {
    soft: arcBand(4.5, 19, 0.01, 11, -52, 0),
    main: thick(
      [
        [20.5, 19],
        [4.5, 19],
        [14.2, 6.6],
      ],
      2.5,
    ),
  },
  "four-lane-code": {
    soft: poly(plus(12, 12, 10, 7.5), { r: 1.5 }),
    main: laneArrow(12),
  },
  "three-lane-code": {
    soft: box(12, 15.75, 20, 7.5, 2) + box(12, 8, 7.5, 12, 2),
    main:
      box(18, 16.75, 7, 2.5, 1.25) +
      arcBand(14.5, 12.75, 2.75, 5.25, 90, 178, 1.75),
  },
  "angle-and-flush": {
    soft: box(12, 3.75, 20, 3.5, 1.5),
    main: carTop(7, 13.75, 0, 1.1) + carTop(16.5, 13.75, 30, 1.1),
  },
  "shortest-longest": {
    soft: arcBand(19, 19, 12.75, 15.25, 180, 270),
    main:
      thick(
        [
          [5, 19],
          [19, 5],
        ],
        2.5,
      ) +
      circle(5, 19, 2.75) +
      circle(19, 5, 2.75),
  },

  // 4 What happens next?
  "read-the-road-ahead": {
    soft: "M2 12Q12 1.5 22 12Q12 22.5 2 12Z",
    main: circle(12, 12, 4.75) + circle(13.6, 10.4, 1.25, { hole: true }),
  },
  "child-behind-the-matatu": {
    soft: matatu.body,
    main: [matatu.stripe, ...matatu.wheels, person(20.25, 10.25, 9.75)],
  },
  "boda-in-the-gap": {
    soft:
      circle(11.25, 4.5, 2.5) +
      box(12.5, 4.5, 2.25, 1.5, 0.6, { hole: true }) +
      poly(
        [
          [9.25, 7.25],
          [12, 6.75],
          [14.75, 10.25],
          [13.25, 11.5],
          [9, 11.5],
          [8.25, 9],
        ],
        { r: 1 },
      ) +
      thick(
        [
          [12, 8.25],
          [15.5, 9.5],
        ],
        1.75,
      ) +
      thick(
        [
          [10, 11],
          [13.25, 14],
          [12.5, 17.25],
        ],
        2,
      ),
    main: [
      circle(5.5, 17.5, 3.5) + circle(5.5, 17.5, 2.1, { hole: true }),
      circle(18.25, 17.5, 3.5) + circle(18.25, 17.5, 2.1, { hole: true }),
      circle(5.5, 17.5, 1) + circle(18.25, 17.5, 1),
      poly(
        [
          [3.25, 12.25],
          [10.5, 11.25],
          [13.5, 10.25],
          [16, 10.5],
          [16.75, 12],
          [14, 13.75],
          [9.5, 14],
          [3.75, 13.5],
        ],
        { r: 0.75 },
      ) +
        box(11.75, 15.75, 5, 3.5, 1) +
        thick(
          [
            [5.5, 17.5],
            [10, 15.75],
          ],
          1.75,
        ) +
        thick(
          [
            [18.25, 17.5],
            [16.25, 9.5],
          ],
          1.75,
        ) +
        thick(
          [
            [16.25, 9.5],
            [14.75, 8.75],
          ],
          1.5,
        ) +
        poly(
          [
            [17, 9.25],
            [19, 9.75],
            [19, 11.75],
            [17.5, 12],
          ],
          { r: 0.5 },
        ),
    ],
  },
  "stops-anywhere": {
    soft: matatuLow.body,
    main: [matatuLow.stripe, ...matatuLow.wheels, pin(17.75, 6.5, 4.25, 14)],
  },
  "doors-animals-potholes": {
    soft: carTop(9, 12, 0, 1.75),
    main: thick(
      [
        [13.25, 8],
        [20, 12.75],
      ],
      2.75,
    ),
  },
  "commentary-drive": {
    soft:
      box(12, 10.5, 20, 15, 4) +
      poly(
        [
          [5.5, 16.5],
          [11, 16.5],
          [5, 21.5],
        ],
        { r: 0.75 },
      ),
    main:
      circle(7.5, 10.5, 1.75) +
      circle(12, 10.5, 1.75) +
      circle(16.5, 10.5, 1.75),
  },

  // 5 In the driver's seat
  "find-it-without-looking": {
    soft: circle(12, 12, 7),
    main:
      circle(12, 12, 9.75) +
      circle(12, 12, 7, { hole: true }) +
      box(12, 12, 16, 2.75, 1) +
      box(12, 16, 2.75, 8, 1) +
      circle(12, 12, 3.25),
  },
  "cockpit-drill": {
    soft: circle(7.5, 12, 5.5) + circle(5.5, 12, 1.75, { hole: true }),
    main:
      box(15, 12, 13, 3, 1.25) +
      box(17.25, 15, 2, 3.5, 0.6) +
      box(20.25, 14.5, 1.75, 2.5, 0.6),
  },
  "warning-lights": {
    soft: circle(12, 12, 4.5),
    main:
      circle(12, 12, 7) +
      circle(12, 12, 4.5, { hole: true }) +
      box(12, 11, 2, 4, 1) +
      circle(12, 14.6, 1.1) +
      arcBand(12, 12, 8.25, 10.25, 130, 230) +
      arcBand(12, 12, 8.25, 10.25, -50, 50),
  },
  "moving-off": {
    soft: box(4.5, 9.75, 5, 2, 1) + box(3.75, 13.75, 3.5, 2, 1),
    main: carSide(14, 19.5, 0.8),
  },
  "stopping-and-parking": {
    soft: box(12, 12, 18, 18, 4),
    main:
      box(9.25, 12, 3, 12, 1) +
      box(11.5, 7.25, 3.5, 2.5, 0) +
      box(11.5, 12.25, 3.5, 2.5, 0) +
      arcBand(12.75, 9.75, 1.25, 3.75, -90, 90),
  },
  "the-right-gear": {
    soft:
      poly(
        [
          [7, 21],
          [9, 15.75],
          [15, 15.75],
          [17, 21],
        ],
        { r: 1 },
      ) +
      box(12, 21.25, 17, 1.5, 0.75) +
      box(12, 18, 5.5, 1.25, 0.6, { hole: true }),
    main:
      circle(12, 8.25, 6.5) +
      poly(
        [
          [8, 5.5],
          [9.5, 5.5],
          [9.5, 7.5],
          [11.25, 7.5],
          [11.25, 5.5],
          [12.75, 5.5],
          [12.75, 7.5],
          [14.5, 7.5],
          [14.5, 5.5],
          [16, 5.5],
          [16, 11],
          [14.5, 11],
          [14.5, 9],
          [12.75, 9],
          [12.75, 11],
          [11.25, 11],
          [11.25, 9],
          [9.5, 9],
          [9.5, 11],
          [8, 11],
        ],
        { hole: true, r: 0.3 },
      ) +
      box(12, 15, 4.5, 1.75, 0.75) +
      box(12, 16.5, 2.5, 3, 0.4),
  },

  // 6 Talking to the road
  "mirror-signal-manoeuvre": {
    soft: poly(
      [
        [22, 12],
        [15.5, 5.75],
        [15.5, 9.5],
        [13.25, 9.5],
        [13.25, 14.5],
        [15.5, 14.5],
        [15.5, 18.25],
      ],
      { r: 0.75 },
    ),
    main: poly(
      [
        [2, 12],
        [8.5, 5.75],
        [8.5, 9.5],
        [10.75, 9.5],
        [10.75, 14.5],
        [8.5, 14.5],
        [8.5, 18.25],
      ],
      { r: 0.75 },
    ),
  },
  "mirrors-and-blind-spots": {
    soft: box(4.25, 17, 4.5, 9, 2) + box(19.75, 17, 4.5, 9, 2),
    main:
      carTop(12, 11, 0, 1.6) +
      box(6.6, 8.5, 2.5, 1.75, 0.6) +
      box(17.4, 8.5, 2.5, 1.75, 0.6),
  },
  "signal-timing": {
    soft: circle(12, 13.5, 8.5),
    main:
      box(12, 3, 4.5, 2.5, 1) +
      box(12, 4.75, 2, 2, 0) +
      box(18.6, 6.4, 3, 1.75, 0.75, { angle: 45 }) +
      thick(
        [
          [12, 13.5],
          [15.5, 9.75],
        ],
        2,
      ) +
      circle(12, 13.5, 2),
  },
  "horn-and-headlights": {
    soft: [6.5, 10.25, 14, 17.75]
      .map((y) => box(17.75, y, 7.5, 2.25, 1.125))
      .join(""),
    main: "M11.5 5L11.5 19L10 19A7 7 0 0 1 10 5Z",
  },
  "who-you-give-way-to": {
    soft: poly(towards(giveWayBig, 0.62), { r: 0.75 }),
    main:
      poly(giveWayBig, { r: 2 }) +
      poly(towards(giveWayBig, 0.62), { hole: true, r: 0.75 }) +
      person(12, 5.5, 7.25),
  },

  // 7 Junctions, turns and overtaking
  "turning-at-junctions": {
    soft: box(12, 8.5, 20, 9, 2) + box(12, 16, 9, 12, 2),
    main:
      box(10.75, 17.5, 2.75, 8, 0.75) +
      arcBand(15.25, 13.5, 3.125, 5.875, 180, 268, 1.75),
  },
  "real-roundabouts": {
    soft: circle(12, 12, 4.25),
    main:
      arcBand(12, 12, 6.25, 8.75, -95, -20, 1.5) +
      arcBand(12, 12, 6.25, 8.75, 25, 100, 1.5) +
      arcBand(12, 12, 6.25, 8.75, 145, 220, 1.5),
  },
  overtaking: {
    soft:
      box(12, 12, 18, 20, 2.5) +
      [4.5, 10.5, 16.5]
        .map((y) => box(12, y, 1.5, 3, 0.75, { hole: true }))
        .join(""),
    main: carTop(7.25, 15.25) + carTop(16.75, 8.25),
  },
  "bends-and-hills": {
    soft: poly(
      [
        [2, 21.5],
        [9, 9],
        [15, 9],
        [22, 21.5],
      ],
      { r: 3 },
    ),
    main:
      arcBand(12, 16, 1.25, 4.25, 90, 270) +
      arcBand(12, 9.5, 1.25, 4.25, -90, 90) +
      poly(
        [
          [12.5, 2.25],
          [12.5, 10.25],
          [7.5, 6.25],
        ],
        { r: 0.5 },
      ),
  },
  "reversing-and-turns": {
    soft: box(7.25, 15, 2.75, 12, 1.375),
    main:
      arcBand(11.75, 9, 3.125, 5.875, 180, 360) +
      box(16.25, 11.25, 2.75, 4.5, 0) +
      poly(
        [
          [12.25, 13],
          [20.25, 13],
          [16.25, 18.5],
        ],
        { r: 0.6 },
      ) +
      box(7.25, 9.5, 2.75, 1.5, 0),
  },
  "crossings-and-hill-parking": {
    soft: box(12, 15.5, 2.75, 13, 1) + box(12, 21, 8, 2, 1),
    main:
      box(12, 9, 19, 3, 1, { angle: 32 }) +
      box(12, 9, 19, 3, 1, { angle: -32 }),
  },

  // 8 Speed and space
  "speed-limits": {
    soft: circle(12, 12, 7.25),
    main: [
      circle(12, 12, 10) + circle(12, 12, 7.25, { hole: true }),
      box(9.75, 8.5, 3.75, 1.6, 0.4) +
        box(8.65, 10, 1.6, 3.5, 0.4) +
        arcBand(9.5, 13.25, 0.9, 2.5, -95, 140),
      box(15, 12, 4.25, 7, 2.1) + box(15, 12, 1.25, 4, 0.6, { hole: true }),
    ],
  },
  "thirty-or-fifty": {
    soft: "M2 16A10 10 0 0 1 22 16L22 17Q22 18.5 20.5 18.5L3.5 18.5Q2 18.5 2 17Z",
    main:
      arcBand(12, 16, 6.75, 8.25, 190, 235) +
      arcBand(12, 16, 6.75, 8.25, 247.5, 292.5) +
      arcBand(12, 16, 6.75, 8.25, 305, 350) +
      thick(
        [
          [12, 16],
          [16.5, 10],
        ],
        2,
      ) +
      circle(12, 16, 2.25),
  },
  "stopping-distance": {
    soft:
      thick(
        [
          [13.5, 13],
          [16.75, 13],
        ],
        1.75,
      ) +
      poly(
        [
          [12.25, 13],
          [14.5, 10.5],
          [14.5, 15.5],
        ],
        { r: 0.4 },
      ) +
      poly(
        [
          [18, 13],
          [15.75, 10.5],
          [15.75, 15.5],
        ],
        { r: 0.4 },
      ),
    main: [...carSide(6.75, 18, 0.48), box(20.25, 12.5, 3, 16, 1)],
  },
  "four-second-rule": {
    soft: poly(
      [
        [7, 4.5],
        [17, 4.5],
        [13.25, 12],
        [17, 19.5],
        [7, 19.5],
        [10.75, 12],
      ],
      { r: 1.5 },
    ),
    main:
      box(12, 3, 14, 2.5, 1.25) +
      box(12, 21, 14, 2.5, 1.25) +
      poly(
        [
          [12, 14.75],
          [16, 19.75],
          [8, 19.75],
        ],
        { r: 0.75 },
      ),
  },
  coasting: {
    soft: circle(12, 12, 9.5),
    main:
      box(8.5, 12, 2.5, 10, 0.75) +
      box(15.5, 12, 2.5, 10, 0.75) +
      box(12, 12, 2.5, 12, 0.5, { angle: -35 }),
  },
  "space-around-you": {
    soft: Array.from({ length: 8 }, (_, i) =>
      arcBand(12, 12, 8.25, 10, -80 + i * 45, -55 + i * 45),
    ).join(""),
    main: carTop(12, 12, 0, 1.15),
  },

  // 9 You, the driver
  "tired-eyes": {
    soft:
      box(17.25, 3, 4, 1.75, 0.6) +
      thick(
        [
          [18.75, 3.25],
          [15.75, 6.5],
        ],
        1.75,
      ) +
      box(17.25, 6.75, 4, 1.75, 0.6),
    main:
      arcBand(12, 4, 8, 10.5, 30, 150) +
      [55, 90, 125]
        .map((a) => box(...polar(12, 4, 12, a), 2, 3.5, 1, { angle: a - 90 }))
        .join(""),
  },
  "the-phone": {
    soft:
      circle(12, 12, 10) +
      circle(12, 12, 7.75, { hole: true }) +
      box(12, 12, 2.25, 17, 0.5, { angle: -45 }),
    main:
      box(12, 12, 7.5, 13, 1.75) + box(12, 11.25, 5, 8.5, 0.6, { hole: true }),
  },
  "alcohol-and-drugs": {
    soft:
      box(10, 14.5, 7.5, 10, 0.75) +
      circle(6.5, 5.5, 2.5) +
      circle(10, 4.5, 2.5) +
      circle(13.5, 5.5, 2.5),
    main:
      box(10, 13.5, 11, 15, 2) +
      box(10, 14.5, 7.5, 10, 0.75, { hole: true }) +
      arcBand(15.5, 13, 2, 4, -90, 90),
  },
  "belts-and-children": {
    soft: box(12, 4.5, 8, 5.5, 2.5) + box(12, 15.5, 19, 13, 4),
    main:
      bust(12, 6, 22) +
      box(12.75, 16.6, 10, 2.25, 1.1, { angle: 42, hole: true }),
  },
  "road-rage": {
    soft: circle(12, 12, 10),
    main:
      box(8.25, 8.25, 4.5, 1.75, 0.875, { angle: 22 }) +
      box(15.75, 8.25, 4.5, 1.75, 0.875, { angle: -22 }) +
      circle(8.75, 11.75, 1.5) +
      circle(15.25, 11.75, 1.5) +
      arcBand(12, 22.5, 5.25, 7, 240, 300),
  },

  // 10 Bad conditions and emergencies
  "night-driving": {
    soft: star(18.25, 5.5, 3.25, 1.1, 4) + star(19.5, 13, 2, 0.75, 4),
    main: crescent([10.5, 13], 8.5, [16.5, 8], 7),
  },
  "rain-and-aquaplaning": {
    soft: "M7 16.5L17.25 16.5A4.25 4.25 0 0 0 17.9 8.05A6 6 0 0 0 6.6 7.6A4.5 4.5 0 0 0 7 16.5Z",
    main: [7.75, 12, 16.25].map((x) => drop(x, 20, 1.85, x, 17.25)).join(""),
  },
  "fog-dust-mud": {
    soft: circle(15, 7, 5),
    main:
      box(9, 6.5, 11, 2.25, 1.125) +
      box(12, 11, 18, 2.25, 1.125) +
      box(8, 15.5, 10, 2.25, 1.125) +
      box(18, 15.5, 6, 2.25, 1.125) +
      box(12.5, 20, 13, 2.25, 1.125),
  },
  skids: {
    soft:
      arcBand(2, 22, 6, 8.25, -75, -15) + arcBand(2, 22, 11, 13.25, -75, -15),
    main: carTop(15, 9, 35, 1.3),
  },
  "braking-hard": {
    soft: circle(11, 13, 8.75),
    main:
      circle(11, 13, 3.5) +
      circle(11, 13, 1.25, { hole: true }) +
      arcBand(11, 13, 6.5, 10.5, -78, -12),
  },
  "when-the-car-fails": {
    soft: circle(10, 14, 4.25) + circle(10, 14, 1.5, { hole: true }),
    main: [
      circle(10, 14, 8) + circle(10, 14, 4.25, { hole: true }),
      star(18.75, 5.25, 3.25, 1.5, 7),
    ],
  },
  "stuck-and-in-the-dark": {
    soft: carSide(12, 18, 0.85),
    main: "M2 22L2 16.5Q5 14 8 16Q11 18 14 16Q17 14 20 16Q21.25 16.75 22 16.25L22 22Z",
  },

  // 11 Your car
  "walk-around": {
    soft: arcBand(12, 12, 8, 10, -50, 225, 1.5),
    main: carTop(12, 12, 0, 1.05),
  },
  "checks-from-the-seat": {
    soft: drop(12, 14.5, 7, 12, 2),
    main: "M5.08 15.5L18.92 15.5A7 7 0 0 1 5.08 15.5Z",
  },
  "symptom-cause-fix": {
    soft: poly(ring(6, 18.5, 5.5, 2.25, 0), { r: 0.3 }),
    main:
      openJaw(17, 7, 4.25, 3.25, -45) +
      thick(
        [
          [7.5, 16.5],
          [15, 9],
        ],
        3,
      ) +
      circle(6.5, 17.5, 3.75) +
      poly(ring(12, 6.5, 17.5, 1.9, 0), { hole: true, r: 0.2 }),
  },
  "loads-and-limits": {
    soft: carSide(12, 21.5, 0.9),
    main:
      box(12, 9.5, 13, 1.5, 0.75) +
      box(7.5, 10, 1.5, 2, 0.4) +
      box(16.5, 10, 1.5, 2, 0.4) +
      box(9, 6, 7, 4.75, 1) +
      box(9, 3.25, 3, 1.75, 0.6) +
      box(9, 3.6, 1.5, 0.9, 0.2, { hole: true }) +
      box(15.5, 6.6, 5, 3.6, 1) +
      box(15.5, 6.6, 1.5, 3.6, 0, { hole: true }),
  },

  // 12 At a crash
  "make-it-safe": {
    soft: poly(towards(TRI, 0.5), { r: 0.6 }),
    main:
      poly(TRI, { r: 2 }) +
      poly(towards(TRI, 0.5), { hole: true, r: 0.6 }) +
      box(6, 20.75, 4, 1.75, 0.875) +
      box(18, 20.75, 4, 1.75, 0.875),
  },
  "calling-for-help": {
    soft: box(12, 12, 9.5, 15.5, 1),
    main: [
      box(12, 12, 12, 20, 2.75) + box(12, 12, 9.5, 15.5, 1, { hole: true }),
      [7.75, 10.25, 12.75]
        .flatMap((y) => [9.5, 12, 14.5].map((x) => circle(x, y, 0.95)))
        .join("") + circle(12, 16.75, 1.6),
    ],
  },
  "dr-abc": {
    soft:
      circle(8, 8.5, 5) +
      circle(16, 8.5, 5) +
      poly(
        [
          [3.4, 10.4],
          [20.6, 10.4],
          [12, 20.5],
        ],
        { r: 1.5 },
      ),
    main: thick(
      [
        [3.25, 12],
        [7, 12],
        [9, 8],
        [12, 16.5],
        [14.5, 10],
        [16, 12],
        [20.75, 12],
      ],
      2.25,
    ),
  },
  "bleeding-burns-shock": {
    soft: box(12, 5.5, 9, 5, 2) + box(12, 6.75, 5, 2.5, 0.5, { hole: true }),
    main:
      box(12, 14, 20, 13, 2.5) +
      poly(plus(12, 14, 4.5, 3), { hole: true, r: 0.4 }),
  },
  "recovery-and-reporting": {
    soft: box(12, 19.75, 20, 2.5, 1.25),
    main:
      circle(4.5, 14.5, 2.4) +
      box(10.25, 15.75, 8.75, 4.25, 2.1) +
      thick(
        [
          [8, 14.5],
          [9.5, 18],
          [6, 17.75],
        ],
        2,
      ) +
      thick(
        [
          [14.25, 16.75],
          [21, 16.75],
        ],
        2.4,
      ) +
      thick(
        [
          [14.25, 15.25],
          [18.25, 19],
          [14.75, 19.75],
        ],
        2.4,
      ),
  },

  // 13 Licence, law and test day
  "act-and-code": {
    soft:
      `M10 13A3.75 3.75 0 0 1 2.5 13Z` +
      `M21.5 13A3.75 3.75 0 0 1 14 13Z${thick(
        [
          [3.25, 13],
          [6.25, 6.5],
          [9.25, 13],
        ],
        1.25,
      )}${thick(
        [
          [14.75, 13],
          [17.75, 6.5],
          [20.75, 13],
        ],
        1.25,
      )}`,
    main:
      box(12, 13, 2.5, 15, 1) +
      box(12, 6, 16, 2.25, 1.125) +
      box(12, 20.75, 10, 2.5, 1.25) +
      circle(12, 3.75, 1.75),
  },
  "pdl-and-l-plates": {
    soft: box(12, 12, 18, 18, 2.5),
    main: box(10, 12, 3.25, 11, 0.75) + box(12, 16, 7, 3, 0.75),
  },
  "licence-classes": {
    soft: box(12, 12, 20, 15, 2.5),
    main:
      bust(7.75, 9.25, 16.5, 0.6) +
      box(15.75, 9, 6, 1.75, 0.875) +
      box(14.75, 12.5, 4, 1.75, 0.875) +
      box(15.75, 16, 6, 1.75, 0.875),
  },
  "documents-and-fines": {
    soft: "M12 2.5L20 5.5L20 11.5C20 16.25 16.5 19.75 12 21.5C7.5 19.75 4 16.25 4 11.5L4 5.5Z",
    main: star(12, 11.75, 4.75, 2),
  },
  "people-and-goods": {
    soft: `M2 11L10.5 11L10.5 7.5Q10.5 6.5 11.5 6.5L15.5 6.5Q16.25 6.5 16.75 7.25L18.5 10.25L20.5 10.75Q22 11.15 22 12.75L22 15.5Q22 16.25 21.25 16.25L20.5 16.25A3.25 3.25 0 0 0 14 16.25L9.5 16.25A3.25 3.25 0 0 0 3 16.25L2.75 16.25Q2 16.25 2 15.5Z${poly(
      [
        [12, 10],
        [12, 7.75],
        [15.25, 7.75],
        [17, 10],
      ],
      { hole: true, r: 0.5 },
    )}`,
    main: [
      circle(6.25, 16.25, 2.6) + circle(6.25, 16.25, 1, { hole: true }),
      circle(17.25, 16.25, 2.6) + circle(17.25, 16.25, 1, { hole: true }),
      `${circle(
        14,
        8.75,
        1.1,
      )}M12.25 10L12.25 9.9A1.75 1.75 0 0 1 15.75 9.9L15.75 10Z`,
      box(4.75, 8.5, 4.5, 5, 0.75) +
        box(4.75, 7.25, 1.5, 2.5, 0.3, { hole: true }) +
        box(8.5, 9, 3.25, 4, 0.75),
    ],
  },
  "test-day": {
    soft: box(12, 13.25, 19, 16.5, 2.5),
    main:
      box(12, 7.25, 19, 4.5, 2) +
      box(7.5, 3.75, 2, 3.5, 1) +
      box(16.5, 3.75, 2, 3.5, 1) +
      thick(
        [
          [8, 15],
          [11, 18],
          [16.5, 12],
        ],
        2.5,
      ),
  },
} as const satisfies Record<LessonId, Glyph>;
