/**
 * `<BoardPaint>`: the board's paint, as shapes.
 *
 * The table used to wear the board's drawing as one picture, stretched over
 * its top. Closed in on a car, a lane line was four or five pixels of that
 * picture spread over thirty on the screen, so the paint went soft exactly
 * when the learner was looking at it. A picture big enough to stay sharp would
 * not fit in a phone's memory.
 *
 * So the same drawing (`fullBoardSvg`, still the one source) is read here and
 * turned into flat triangles: every field, road, line, dash and arrow is a
 * shape with a hard edge, sharp however close the view comes, and the whole
 * board costs less memory than one small picture. The lane numbers are the
 * only letters; they come from a small sheet of digits.
 *
 * Each colour is a surface (grass, tarmac or road paint, `board-surfaces.ts`)
 * with its own grain, so close up the tarmac shows its stones and the grass
 * its fibres. The drawing is cut into runs of one surface each, painted one
 * after another in the drawing's own order (an island's grass over the
 * road, the road's lines over both).
 *
 * The shapes are worked out once a page and shared by every table that
 * shows them (`dispose={null}`).
 */
import {
  BOUNDS,
  COLORS,
  fullBoardSvg,
  LANE_NUMBER,
  laneNumbers,
} from "@workspace/board-core/full-board";
import * as React from "react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";

import {
  boardSurfaces,
  detail,
  PLAIN_PX,
  SHARP_PX,
  type Surface,
  SURFACE_PROGRAM,
  type SurfaceKind,
  TONE,
} from "./board-surfaces";

/** Points along a curve. A lane ring is 125 m round: this keeps it round. */
const CURVE_STEPS = 48;

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** What a colour of the drawing is made of on the table. */
function kindOf(colour: string): SurfaceKind {
  const c = colour.toLowerCase();
  if (c === COLORS.grass || c === COLORS.island) return "grass";
  if (c === COLORS.asphalt || c === COLORS.kerbBlack) return "tarmac";
  return "paint";
}

/** Triangles of one surface, painted one after another. */
type Run = {
  kind: SurfaceKind;
  positions: number[];
  colors: number[];
  uvs: number[];
};

/**
 * Triangles lying on the table, gathered in the order they are painted: a
 * new run each time the surface changes (grass, then the roads over it, then
 * their lines, then an island's grass over the road...).
 */
class Flat {
  runs: Run[] = [];
  private kind: SurfaceKind = "grass";

  /** One triangle, turned to face up whichever way round it was given. */
  tri(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cx: number,
    cz: number,
    color: THREE.Color,
  ) {
    const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(cross) < 1e-9) return;
    const flip = cross > 0;
    this.point(ax, az, color);
    if (flip) {
      this.point(cx, cz, color);
      this.point(bx, bz, color);
    } else {
      this.point(bx, bz, color);
      this.point(cx, cz, color);
    }
  }

  private point(x: number, z: number, color: THREE.Color) {
    let run = this.runs[this.runs.length - 1];
    if (!run || run.kind !== this.kind) {
      run = { kind: this.kind, positions: [], colors: [], uvs: [] };
      this.runs.push(run);
    }
    run.positions.push(x, 0, z);
    run.colors.push(color.r, color.g, color.b);
    // Board metres: each surface's tiles say how far they stretch.
    run.uvs.push(x, z);
  }

  /** Every triangle of a geometry drawn in the drawing's own x and y. */
  add(geometry: THREE.BufferGeometry, color: THREE.Color, kind: SurfaceKind) {
    this.kind = kind;
    const at = geometry.getAttribute("position");
    const index = geometry.getIndex();
    const count = index ? index.count : at.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      this.tri(
        at.getX(a),
        at.getY(a),
        at.getX(b),
        at.getY(b),
        at.getX(c),
        at.getY(c),
        color,
      );
    }
    geometry.dispose();
  }
}

/** Cut a line of points into its dashes: so long on, so long off, and again. */
export function dashes(
  points: THREE.Vector2[],
  pattern: number[],
): THREE.Vector2[][] {
  const out: THREE.Vector2[][] = [];
  if (points.length < 2 || pattern.length === 0) return out;
  // An odd list repeats itself to make an even one, as SVG has it.
  const steps = pattern.length % 2 ? [...pattern, ...pattern] : pattern;
  if (steps.some((v) => !(v > 0))) return [points];
  let step = 0;
  let left = steps[0]!;
  let dash: THREE.Vector2[] | null = [points[0]!.clone()];
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1]!;
    const to = points[i]!;
    const length = from.distanceTo(to);
    let done = 0;
    while (length - done > left + 1e-9) {
      done += left;
      const cut = from.clone().lerp(to, done / length);
      if (dash) {
        dash.push(cut);
        if (dash.length > 1) out.push(dash);
        dash = null;
      } else {
        dash = [cut];
      }
      step = (step + 1) % steps.length;
      left = steps[step]!;
    }
    left -= length - done;
    if (dash) dash.push(to.clone());
  }
  if (dash && dash.length > 1) {
    const reach = dash[0]!.distanceTo(dash[dash.length - 1]!);
    if (reach > 1e-4) out.push(dash);
  }
  return out;
}

function patternOf(node: Element | undefined): number[] | null {
  const raw = node?.getAttribute?.("stroke-dasharray");
  if (!raw || raw === "none") return null;
  const values = raw
    .split(/[\s,]+/)
    .map(Number)
    .filter((v) => Number.isFinite(v));
  return values.length > 0 ? values : null;
}

type Style = {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeLineJoin?: string;
  strokeLineCap?: string;
  strokeMiterLimit?: number;
};

const painted = (value: string | undefined) =>
  value !== undefined && value !== "none" && value !== "transparent";

/** One surface's run of the drawing, ready to paint in its turn. */
export type PaintRun = { kind: SurfaceKind; geometry: THREE.BufferGeometry };

/** The whole drawing as flat meshes, one a run, in painting order. */
function paintGeometry(): PaintRun[] {
  const svg = fullBoardSvg({ noKerbs: true, numbers: false });
  const { paths } = new SVGLoader().parse(svg);
  const flat = new Flat();
  const tint = new Map<string, THREE.Color>();
  const colorOf = (value: string) => {
    let color = tint.get(value);
    if (!color) {
      color = new THREE.Color().setStyle(value);
      tint.set(value, color);
    }
    return color;
  };

  for (const path of paths) {
    const style = (path.userData?.style ?? {}) as Style;
    const node = path.userData?.node as Element | undefined;

    if (painted(style.fill)) {
      const shapes = SVGLoader.createShapes(path);
      if (shapes.length > 0) {
        flat.add(
          new THREE.ShapeGeometry(shapes, CURVE_STEPS),
          colorOf(style.fill as string),
          kindOf(style.fill as string),
        );
      }
    }

    if (painted(style.stroke) && (style.strokeWidth ?? 1) > 0) {
      const color = colorOf(style.stroke as string);
      const kind = kindOf(style.stroke as string);
      const pattern = patternOf(node);
      for (const sub of path.subPaths) {
        const points = sub.getPoints(CURVE_STEPS);
        if (points.length < 2) continue;
        const runs = pattern ? dashes(points, pattern) : [points];
        for (const run of runs) {
          // A dash is cut square, whatever cap the line has.
          const stroke = SVGLoader.pointsToStroke(
            run,
            style as Parameters<typeof SVGLoader.pointsToStroke>[1],
            12,
            0.001,
          );
          if (stroke) flat.add(stroke, color, kind);
        }
      }
    }
  }

  if (flat.runs.length === 0) {
    throw new Error("the board drawing gave no shapes");
  }
  return flat.runs.map((run) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(run.positions, 3),
    );
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(run.colors, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(run.uvs, 2));
    const normals = new Float32Array(run.positions.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    return { kind: run.kind, geometry };
  });
}

/** Pixels across one digit on the sheet: sharp to about 80 px a metre. */
const DIGIT_PX = 192;
/** Metres across the square a digit is lettered in. */
const DIGIT_BOX = 2.4;

/** The digits 1 to 4 side by side, white on nothing. */
function digitSheet(count: number): THREE.Texture {
  if (typeof document === "undefined") {
    return new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  }
  const canvas = document.createElement("canvas");
  canvas.width = DIGIT_PX * count;
  canvas.height = DIGIT_PX;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const ctx = canvas.getContext("2d");
  if (!ctx) return texture;
  const scale = DIGIT_PX / DIGIT_BOX;
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${LANE_NUMBER.weight} ${LANE_NUMBER.size * scale}px ${LANE_NUMBER.family}`;
  for (let i = 0; i < count; i += 1) {
    ctx.fillText(
      String(i + 1),
      DIGIT_PX * (i + 0.5),
      (DIGIT_BOX / 2 + LANE_NUMBER.baseline) * scale,
    );
  }
  return texture;
}

/** A square for each painted lane number, turned to read along its lane. */
function numberGeometry(count: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const half = DIGIT_BOX / 2;
  // The corners of the square on the page: x to the right, y down.
  const corners: [number, number][] = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ];
  for (const number of laneNumbers()) {
    if (number.lane > count) continue;
    const cos = Math.cos(number.bearing);
    const sin = Math.sin(number.bearing);
    const u0 = (number.lane - 1) / count;
    const u1 = number.lane / count;
    const placed = corners.map(([lx, lz]) => ({
      x: number.x + lx * cos - lz * sin,
      z: number.z + lx * sin + lz * cos,
      u: lx < 0 ? u0 : u1,
      v: lz < 0 ? 1 : 0,
    }));
    // Two triangles, wound to face up.
    for (const i of [0, 2, 1, 0, 3, 2]) {
      const p = placed[i]!;
      positions.push(p.x, 0, p.z);
      uvs.push(p.u, p.v);
      normals.push(0, 1, 0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

type Paint = {
  runs: PaintRun[];
  numbers: THREE.BufferGeometry;
  /** The surfaces, sharp (high tier) or plain; made when first asked for. */
  surfaces: (sharp: boolean) => Record<SurfaceKind, Surface>;
  sheet: THREE.Texture;
};
let made: Paint | null | undefined;

/**
 * The surfaces, once a page each. A plain table takes the sharp ones when a
 * sharp table has already made them, rather than make a second set.
 */
function surfaceSets() {
  let sharp: Record<SurfaceKind, Surface> | null = null;
  let plain: Record<SurfaceKind, Surface> | null = null;
  return (wanted: boolean) => {
    if (wanted) return (sharp ??= boardSurfaces(SHARP_PX, true));
    return sharp ?? (plain ??= boardSurfaces(PLAIN_PX, false));
  };
}

/**
 * The board's paint as shapes, worked out the first time it is asked for.
 * Null when the drawing cannot be read as shapes: the table then wears it
 * as a picture (`paintPicture`).
 */
export function boardPaintShapes(): Paint | null {
  if (made !== undefined) return made;
  try {
    const count = Math.max(1, ...laneNumbers().map((n) => n.lane));
    made = {
      runs: paintGeometry(),
      numbers: numberGeometry(count),
      surfaces: surfaceSets(),
      sheet: digitSheet(count),
    };
  } catch {
    made = null;
  }
  return made;
}

const programKey = () => SURFACE_PROGRAM;

/**
 * One surface's material: its grain, its patches and, on high, its bumps.
 * Laid on the paint's runs (`colour` none: the drawing's colours, one plane
 * painted in order), or on something solid of one colour.
 */
function SurfaceMaterial({
  surface,
  relief,
  colour,
}: {
  surface: Surface;
  relief: boolean;
  colour?: string;
}) {
  const onBeforeCompile = React.useMemo(() => detail(surface), [surface]);
  const tint = React.useMemo(
    () =>
      colour
        ? new THREE.Color(colour)
            .multiply(surface.gain)
            .multiplyScalar(1 / TONE)
        : surface.gain,
    [colour, surface],
  );
  const paint = colour === undefined;
  return (
    <meshStandardMaterial
      vertexColors={paint}
      color={tint}
      map={surface.map}
      normalMap={relief ? surface.relief() : null}
      normalScale={[surface.normalScale, surface.normalScale]}
      roughness={surface.roughness}
      envMapIntensity={0.4}
      depthWrite={!paint}
      polygonOffset={paint}
      polygonOffsetFactor={-1}
      polygonOffsetUnits={-1}
      onBeforeCompile={onBeforeCompile}
      customProgramCacheKey={programKey}
    />
  );
}

/**
 * The board's turf on something raised from it (the central reserves and
 * the island), in its own green; null when the board's paint could not be
 * had as shapes, and the caller keeps its plain green.
 */
export function RaisedTurf({
  colour,
  relief,
}: {
  colour: string;
  relief: boolean;
}) {
  const paint = boardPaintShapes();
  if (!paint) return null;
  return (
    <SurfaceMaterial
      key={relief ? "relief" : "flat"}
      surface={paint.surfaces(relief).grass}
      relief={relief}
      colour={colour}
    />
  );
}

export function BoardPaint({
  paint,
  shadows,
  anisotropy,
  relief = shadows,
}: {
  paint: Paint;
  /** The paint takes the shadows of the cars and kerbs. */
  shadows: boolean;
  /** How far the grain may be sharpened at a slant; the chip's limit. */
  anisotropy: number;
  /**
   * The sharp surfaces, the tarmac's stones and the turf's fibres standing
   * up in the light (normal maps). With the shadows unless asked: the high
   * tier. A phone that struggles gets the plain ones, tiles half as wide
   * and no bumps.
   */
  relief?: boolean;
}) {
  // Made here, the first time: a moment's work, once a page.
  const surfaces = paint.surfaces(relief);
  React.useEffect(() => {
    // Shared by every table: the sharpest any of them asks for.
    const textures = [paint.sheet];
    for (const surface of Object.values(surfaces)) {
      textures.push(surface.map, surface.patches);
      if (relief) textures.push(surface.relief());
    }
    for (const texture of textures) {
      if (texture.anisotropy < anisotropy) {
        texture.anisotropy = anisotropy;
        texture.needsUpdate = true;
      }
    }
  }, [paint, surfaces, anisotropy, relief]);
  return (
    // Shared shapes and pictures: nothing here is freed when a table goes.
    <group dispose={null}>
      {/* Everything is on one plane and painted in order, so nothing here
          writes depth: a later shape simply covers an earlier one, as paint
          does (the runs go one after another, between 1 and 2). The nudge
          keeps it clear of the table top just beneath it. After everything
          solid, so the cars and kerbs standing on it cover it. */}
      {paint.runs.map((run, i) => (
        <mesh
          key={i}
          geometry={run.geometry}
          receiveShadow={shadows}
          renderOrder={1 + i / paint.runs.length}
        >
          {/* A new material when the bumps come or go: the shader changes. */}
          <SurfaceMaterial
            key={relief ? "relief" : "flat"}
            surface={surfaces[run.kind]}
            relief={relief}
          />
        </mesh>
      ))}
      {/* Before anything else see-through: a car's soft shadow lies over a
          number. The lines are white under the grain; the digits carry no
          grain, so they are toned to the same white. */}
      <mesh geometry={paint.numbers} receiveShadow={shadows} renderOrder={-1}>
        <meshStandardMaterial
          color="#d4d4d4"
          map={paint.sheet}
          transparent
          roughness={0.95}
          envMapIntensity={0.4}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-2}
        />
      </mesh>
    </group>
  );
}

// ---- the paint as one picture, when the shapes cannot be had ----------------

const BOARD_W = BOUNDS.x1 - BOUNDS.x0;
const BOARD_H = BOUNDS.z1 - BOUNDS.z0;

/**
 * Give the flat drawing some tooth: fine grain like flock and tarmac, and
 * broader patches so no large area looks printed.
 */
function roughen(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const t = tile.getContext("2d");
  if (!t) return;
  const image = t.createImageData(256, 256);
  const rnd = seeded(7);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 196 + rnd() * 59;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  t.putImageData(image, 0, 0);
  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 0.55;
  ctx.scale(11, 11);
  ctx.fillRect(0, 0, width / 11 + 1, height / 11 + 1);
  ctx.restore();
}

/**
 * Paint the board's top from its drawing, as one picture: only when the
 * drawing could not be read as shapes (or `?paint=picture`, to set the two
 * side by side). Resolves once it can be used; the caller frees it.
 */
export function paintPicture(width: number): Promise<THREE.CanvasTexture> {
  return new Promise((resolve, reject) => {
    const svg = fullBoardSvg({ width, noKerbs: true });
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const image = new Image();
    image.onload = () => {
      const height = Math.round((width * BOARD_H) / BOARD_W);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) {
        reject(new Error("no 2d canvas"));
        return;
      }
      ctx.drawImage(image, 0, 0, width, height);
      roughen(ctx, width, height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      resolve(texture);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("the board drawing did not load"));
    };
    image.src = url;
  });
}
