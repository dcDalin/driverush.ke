/**
 * A Kenyan road's wear, drawn onto a scene's markings layer (owner,
 * 2026-12-05: "better environment realism to mimic kenyan roads"): no tar
 * here is fresh. Drawn in the page once, on the same canvas as the paint,
 * so it costs nothing to download or draw:
 *
 *  - the paint worn: chipped, faded, thinner where the tyres run;
 *  - patches of newer, darker tar where a pothole was filled, and the odd
 *    crack running off a patch;
 *  - a dark band of oil and rubber down the middle of each lane, where
 *    engines drip and tyres don't run;
 *  - red murram dust blown in from the verges, thickest at the tar's edge;
 *  - wide pale blotches where the sun has greyed the tar.
 *
 * Soft things are gradients, never the canvas's blur filter per shape
 * (hundreds of blurs on a road-sized canvas took seconds, and the scene
 * missed its loading limit). Only the junction edge dust blurs, once, at
 * a quarter size.
 *
 * Everything is seeded, so a scene's road wears the same every time.
 */

/** A number from 0 to 1 for each call, the same run for the same seed. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A pattern of holes to rub the paint with: chips and faded patches. */
function rubPattern(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
): CanvasPattern | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return null;
  // Broad fade: soft blotches taking a little of the paint away.
  for (let i = 0; i < 26; i += 1) {
    const r = size * (0.05 + rand() * 0.12);
    const x = rand() * size;
    const y = rand() * size;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${0.25 + rand() * 0.3})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Chips: small hard-edged gaps where the paint has flaked off.
  for (let i = 0; i < size * 1.6; i += 1) {
    const w = 1 + rand() * 4;
    const h = 1 + rand() * 3;
    g.fillStyle = `rgba(0,0,0,${0.55 + rand() * 0.45})`;
    g.fillRect(rand() * size, rand() * size, w, h);
  }
  return ctx.createPattern(canvas, "repeat");
}

/**
 * Rubs the paint already on `ctx` (call it after the paint, before the
 * tar's own marks): chipped and faded, the same over the whole layer.
 */
export function wearPaint(ctx: CanvasRenderingContext2D, seed: number) {
  const rand = seeded(seed);
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.globalAlpha = 1;
  for (const size of [256, 97]) {
    const pattern = rubPattern(ctx, size, rand);
    if (!pattern) continue;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

export type WearSpec = {
  /** Canvas pixels in a metre. */
  perMetre: number;
  /** Where the tar is on the canvas (pixels); left out, the whole canvas. */
  tar?: Path2D;
  /**
   * Each lane's middle line (canvas pixels): the oil band runs down it.
   * Left out, no bands.
   */
  lanes?: readonly (readonly { x: number; y: number }[])[];
  /**
   * The tar's edges (canvas pixels, each a line with the verge's side
   * given as a unit normal pointing off the road): the dust lies along
   * them. Left out, the outline of `tar`.
   */
  edges?: readonly {
    points: readonly { x: number; y: number }[];
    out: { x: number; y: number };
  }[];
  /** How many patches a hundred square metres of tar (default 1.2). */
  patches?: number;
  seed: number;
};

const PATCH = "rgba(10,10,12,0.5)";
const AGED = "rgba(150,146,138,0.06)";
const OIL = "rgba(8,8,8,0.32)";
const DUST = "164,92,58";
const CRACK = "rgba(8,8,8,0.42)";

/** Draws the tar's own wear (patches, cracks, oil, dust) over the paint. */
export function weatherTar(ctx: CanvasRenderingContext2D, spec: WearSpec) {
  const rand = seeded(spec.seed * 7 + 3);
  const { width, height } = ctx.canvas;
  const m = spec.perMetre;
  ctx.save();
  if (spec.tar) ctx.clip(spec.tar);
  ctx.globalCompositeOperation = "source-over";

  // Sun-aged tar: wide, pale, soft blotches where it has greyed (a soft
  // gradient each: the canvas's blur filter, per shape, is far too slow).
  for (let i = 0; i < Math.round((width * height) / (m * m) / 110); i += 1) {
    const r = m * (2 + rand() * 5);
    ctx.save();
    ctx.translate(rand() * width, rand() * height);
    ctx.rotate(rand() * Math.PI);
    ctx.scale(1.8, 1);
    const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    soft.addColorStop(0, AGED);
    soft.addColorStop(1, "rgba(150,146,138,0)");
    ctx.fillStyle = soft;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  // Oil and rubber down each lane's middle: a soft, uneven band, built of
  // faint strokes, widest faintest.
  for (const lane of spec.lanes ?? []) {
    ctx.strokeStyle = OIL;
    ctx.lineCap = "round";
    for (let pass = 0; pass < 5; pass += 1) {
      ctx.lineWidth = m * (0.25 + pass * 0.22);
      ctx.globalAlpha = 0.34 - pass * 0.055;
      ctx.beginPath();
      lane.forEach((p, i) => {
        const wobble = (rand() - 0.5) * m * 0.15;
        if (i) ctx.lineTo(p.x, p.y + wobble);
        else ctx.moveTo(p.x, p.y + wobble);
      });
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Patches: newer tar over filled potholes, squarish, a little skew.
  const area = (width * height) / (m * m);
  const count = Math.round((area / 100) * (spec.patches ?? 1.2));
  for (let i = 0; i < count; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const w = m * (0.6 + rand() * 2.2);
    const h = m * (0.5 + rand() * 1.4);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 0.5);
    ctx.fillStyle = PATCH;
    ctx.beginPath();
    // A rough-edged rectangle, as a patch is cut.
    const corners = [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ] as const;
    corners.forEach(([cx, cy], j) => {
      const jx = cx + (rand() - 0.5) * m * 0.2;
      const jy = cy + (rand() - 0.5) * m * 0.2;
      if (j) ctx.lineTo(jx, jy);
      else ctx.moveTo(jx, jy);
    });
    ctx.closePath();
    ctx.fill();
    // Now and then a crack runs off it.
    if (rand() < 0.45) {
      ctx.strokeStyle = CRACK;
      ctx.lineWidth = Math.max(1, m * 0.025);
      ctx.beginPath();
      let cx = w / 2;
      let cy = (rand() - 0.5) * h;
      ctx.moveTo(cx, cy);
      const steps = 4 + Math.floor(rand() * 6);
      for (let s = 0; s < steps; s += 1) {
        cx += m * (0.2 + rand() * 0.4);
        cy += (rand() - 0.5) * m * 0.35;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Murram dust from the verges, thick at the edge and fading inward: a
  // gradient across a ragged band along each edge.
  for (const edge of spec.edges ?? []) {
    const pts = edge.points;
    if (pts.length < 2) continue;
    const reach = m * (1.1 + rand() * 0.5);
    const first = pts[0]!;
    const dust = ctx.createLinearGradient(
      first.x,
      first.y,
      first.x - edge.out.x * reach,
      first.y - edge.out.y * reach,
    );
    dust.addColorStop(0, `rgba(${DUST},0.5)`);
    dust.addColorStop(0.45, `rgba(${DUST},0.2)`);
    dust.addColorStop(1, `rgba(${DUST},0)`);
    ctx.fillStyle = dust;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    for (let i = pts.length - 1; i >= 0; i -= 1) {
      const p = pts[i]!;
      const inward = reach * (0.7 + rand() * 0.5);
      ctx.lineTo(p.x - edge.out.x * inward, p.y - edge.out.y * inward);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // No edges given: dust inside the tar wherever it meets the verge, and
  // never where one road's tar meets another's (a junction's box).
  if (!spec.edges && spec.tar) edgeDust(ctx, spec.tar, m);
}

/**
 * Dust along the inside of the tar's outer edge: the tar's shape blurred,
 * taken from the tar itself, leaves a soft rim only where tar meets
 * something else. Worked at a quarter size (dust is soft), then laid on.
 */
function edgeDust(ctx: CanvasRenderingContext2D, tar: Path2D, m: number) {
  if (typeof document === "undefined") return;
  const { width, height } = ctx.canvas;
  const q = 0.25;
  const w = Math.max(1, Math.round(width * q));
  const h = Math.max(1, Math.round(height * q));
  const shape = (blur: number) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return null;
    g.filter = blur ? `blur(${blur}px)` : "none";
    g.scale(q, q);
    g.fillStyle = "#fff";
    g.fill(tar);
    return c;
  };
  const sharp = shape(0);
  const soft = shape(Math.max(1, Math.round(m * q * 1.1)));
  if (!sharp || !soft) return;
  const dust = document.createElement("canvas");
  dust.width = w;
  dust.height = h;
  const d = dust.getContext("2d");
  if (!d) return;
  d.fillStyle = `rgb(${DUST})`;
  d.fillRect(0, 0, w, h);
  // Only on the tar, and less of it the further in from the edge.
  d.globalCompositeOperation = "destination-in";
  d.drawImage(sharp, 0, 0);
  d.globalCompositeOperation = "destination-out";
  d.drawImage(soft, 0, 0);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(dust, 0, 0, width, height);
  ctx.restore();
}

/** A whole number for a string, the same every time (a scene's seed). */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** Points along a straight line, `step` apart, for a ragged stroke. */
export function along(
  from: { x: number; y: number },
  to: { x: number; y: number },
  step: number,
): { x: number; y: number }[] {
  const n = Math.max(
    1,
    Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step),
  );
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / n,
    y: from.y + ((to.y - from.y) * i) / n,
  }));
}
