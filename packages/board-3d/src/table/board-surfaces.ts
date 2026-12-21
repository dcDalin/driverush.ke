/**
 * What the board's paint is made of, close up: tarmac, turf and road paint,
 * each with its own grain (`board-paint.tsx` lays them on the shapes).
 *
 * The board's colours stay the drawing's (`COLORS`): every picture here is
 * grey, or very nearly, and only darkens and lightens the colour it lies on,
 * so from across the room the grass is the same green and the tarmac the same
 * near black as before. Close up the tarmac shows its stones (a bump for each
 * on the high tier), the grass short fibres like flock, and the lines the
 * stones under them and a little wear.
 *
 * All of it is worked out on the phone, once a page, from numbers: no
 * pictures to download, and nothing to fetch offline. Each picture is a tile
 * that wraps without a seam. A tile on its own repeats every few metres, so
 * each surface also wears a second, much larger and softer one (patches of
 * newer bitumen, lighter and darker turf) that breaks the repeat up; the
 * material mixes the two (`detail`).
 */
import * as THREE from "three";

/**
 * Pixels across a tile of tarmac and of grass: sharp a couple of metres off
 * on the high tier, half that on a phone that struggles (a quarter of the
 * work and the memory; its screen is small). The paint's own tile is half
 * again: lines are narrow, their wear needs less.
 */
export const SHARP_PX = 1024;
export const PLAIN_PX = 512;
/** The large, soft tiles that break the repeat. */
const PATCH_PX = 256;

/** Metres a tile covers before it repeats. */
const TARMAC_SPAN = 6;
const GRASS_SPAN = 4;
/** Over the tarmac's own span, so the lines lie over the same stones. */
const PAINT_SPAN = TARMAC_SPAN;
/** Spans that are no multiple of the tiles', so the two never line up. */
const TARMAC_PATCH_SPAN = 87;
const GRASS_PATCH_SPAN = 67;

/**
 * How much the table's light darkens the drawing's colours on average: what
 * the old single grain did, kept so the board reads the same from afar.
 * Something solid that never wore the grain (a raised green) is not
 * darkened: its colour is already the one it shows.
 */
export const TONE = 0.65;
/**
 * The tarmac a shade lighter than the drawing's near black, so its stones
 * can be seen at all: still the same dark, only less like ink.
 */
const TARMAC_LIFT = 1.4;

export type SurfaceKind = "grass" | "tarmac" | "paint";

/** One surface's material, shared by every table on the page. */
export type Surface = {
  /** Grey detail over the drawing's colour; its alpha is the roughness. */
  map: THREE.Texture;
  /** The large soft tile, and how strongly it shows (0 to 1). */
  patches: THREE.Texture;
  patchMix: number;
  patchScale: number;
  /** Brings the average of the detail back to `TONE`. */
  gain: THREE.Color;
  roughness: number;
  normalScale: number;
  /** The bumps, made the first time a table on the high tier asks. */
  relief: () => THREE.Texture;
};

/** A repeatable run of random numbers, 0 to 1 (mulberry32: quick). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A byte from 0 to 1 (`Math.round` is slow in these loops). */
const byte = (v: number) => (clamp01(v) * 255 + 0.5) | 0;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const step = (a: number, b: number, v: number) =>
  smooth(clamp01((v - a) / (b - a)));

/**
 * The same soft bumps read at single points (`x`, `y` in pixels), for a
 * field only looked at here and there: no need to work out every pixel.
 */
function softPoints(size: number, cells: number, rnd: () => number) {
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rnd();
  return (x: number, y: number) => {
    const fx = (x * cells) / size;
    const fy = (y * cells) / size;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = smooth(fx - x0);
    const ty = smooth(fy - y0);
    const at = (gx: number, gy: number) =>
      grid[
        (((gy % cells) + cells) % cells) * cells +
          (((gx % cells) + cells) % cells)
      ]!;
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return top + (bottom - top) * ty;
  };
}

/** A seamless field of soft bumps, `cells` of them across the tile, 0 to 1. */
function softNoise(size: number, cells: number, rnd: () => number) {
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rnd();
  const lo = new Int32Array(size);
  const hi = new Int32Array(size);
  const t = new Float32Array(size);
  for (let p = 0; p < size; p += 1) {
    const f = (p * cells) / size;
    const at = Math.floor(f);
    lo[p] = at % cells;
    hi[p] = (at + 1) % cells;
    t[p] = smooth(f - at);
  }
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const r0 = lo[y]! * cells;
    const r1 = hi[y]! * cells;
    const ty = t[y]!;
    for (let x = 0; x < size; x += 1) {
      const tx = t[x]!;
      const a = grid[r0 + lo[x]!]!;
      const b = grid[r0 + hi[x]!]!;
      const c = grid[r1 + lo[x]!]!;
      const d = grid[r1 + hi[x]!]!;
      const top = a + (b - a) * tx;
      out[y * size + x] = top + (c + (d - c) * tx - top) * ty;
    }
  }
  return out;
}

/** A box blur that wraps round the tile's edges, so it keeps no seam. */
function blur(field: Float32Array, size: number, radius: number) {
  const across = new Float32Array(field.length);
  const out = new Float32Array(field.length);
  const span = radius * 2 + 1;
  const mask = size - 1;
  const wrap = (v: number) => v & mask;
  for (let y = 0; y < size; y += 1) {
    const row = y * size;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += field[row + wrap(k)]!;
    for (let x = 0; x < size; x += 1) {
      across[row + x] = sum / span;
      sum +=
        field[row + wrap(x + radius + 1)]! - field[row + wrap(x - radius)]!;
    }
  }
  // Down the tile a whole row at a time, which the memory likes better.
  const sum = new Float32Array(size);
  for (let k = -radius; k <= radius; k += 1) {
    const row = wrap(k) * size;
    for (let x = 0; x < size; x += 1) sum[x] = sum[x]! + across[row + x]!;
  }
  for (let y = 0; y < size; y += 1) {
    const row = y * size;
    const enter = wrap(y + radius + 1) * size;
    const leave = wrap(y - radius) * size;
    for (let x = 0; x < size; x += 1) {
      out[row + x] = sum[x]! / span;
      sum[x] = sum[x]! + across[enter + x]! - across[leave + x]!;
    }
  }
  return out;
}

/** Linear light to the byte an sRGB picture keeps, from a table. */
const SRGB = (() => {
  const table = new Uint8Array(4096);
  for (let i = 0; i < table.length; i += 1) {
    const c = i / (table.length - 1);
    const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
    table[i] = Math.round(s * 255);
  }
  return table;
})();
const srgb = (linear: number) => SRGB[(clamp01(linear) * 4095 + 0.5) | 0]!;

/** The slopes of a height field as a normal map (`strength`: how steep). */
function normalsOf(height: Float32Array, size: number, strength: number) {
  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;
  for (let y = 0; y < size; y += 1) {
    const up = ((y - 1) & mask) * size;
    const down = ((y + 1) & mask) * size;
    const row = y * size;
    for (let x = 0; x < size; x += 1) {
      const nx =
        -(height[row + ((x + 1) & mask)]! - height[row + ((x - 1) & mask)]!) *
        strength;
      const ny = -(height[down + x]! - height[up + x]!) * strength;
      const k = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = (row + x) * 4;
      data[i] = byte(nx * k * 0.5 + 0.5);
      data[i + 1] = byte(ny * k * 0.5 + 0.5);
      data[i + 2] = byte(k * 0.5 + 0.5);
      data[i + 3] = 255;
    }
  }
  return data;
}

/** A tile for the GPU: wraps, smooth at every distance (mipmaps). */
function tile(data: Uint8Array, size: number, colour: boolean, span: number) {
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  // The shapes' texture coordinates are board metres.
  texture.repeat.set(1 / span, 1 / span);
  texture.needsUpdate = true;
  return texture;
}

/** A tile of one colour, where there is no page to work them out on. */
function flatTile(r: number, g: number, b: number, a: number) {
  const texture = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

type Tile = { data: Uint8Array; mean: number };

/**
 * Tarmac: dark bitumen, a little uneven and pitted, packed with stones of
 * many greys and sizes, a few pale ones. The stones stand proud (`height`)
 * and are worn a little smoother than the bitumen between them.
 */
function tarmac(size: number): Tile & { height: Float32Array } {
  const n = size * size;
  const rnd = seeded(11);
  const mask = size - 1;
  const height = new Float32Array(n);
  const tone = new Float32Array(n);
  const rough = new Float32Array(n);
  const uneven = softNoise(size, 24, rnd);
  for (let i = 0; i < n; i += 1) {
    const pit = rnd();
    height[i] = -0.6 * pit * pit * pit;
    tone[i] = 0.13 + 0.05 * uneven[i]! - 0.03 * pit;
    rough[i] = 0.97;
  }
  // Stones from about one centimetre to four across, most of them small,
  // over a good part of the surface (on the sharp tile, 6 mm a pixel).
  const scale = size / 1024;
  const count = Math.round(n * 0.056);
  for (let k = 0; k < count; k += 1) {
    const u = rnd();
    const r = (0.8 + 2.6 * u * u) * scale;
    const squash = 0.55 + 0.45 * rnd();
    const turn = rnd() * Math.PI;
    // Turned and squashed into a unit circle, the division done once.
    const ax = Math.cos(turn) / r;
    const ay = Math.sin(turn) / r;
    const bx2 = -Math.sin(turn) / (r * squash);
    const by2 = Math.cos(turn) / (r * squash);
    const cx = rnd() * size;
    const cy = rnd() * size;
    const proud = r * (0.35 + 0.35 * rnd());
    const shade =
      rnd() < 0.07 ? 0.75 + 0.2 * rnd() : 0.26 + 0.34 * rnd() * rnd() + 0.1;
    const polish = 0.74 + 0.18 * rnd();
    const reach = Math.ceil(r);
    const bx = Math.floor(cx);
    const by = Math.floor(cy);
    for (let dy = -reach; dy <= reach; dy += 1) {
      const py = by + dy;
      const ry = py + 0.5 - cy;
      const row = (py & mask) * size;
      for (let dx = -reach; dx <= reach; dx += 1) {
        const pxl = bx + dx;
        const rx = pxl + 0.5 - cx;
        const a = rx * ax + ry * ay;
        const b = rx * bx2 + ry * by2;
        const d = a * a + b * b;
        if (d >= 1) continue;
        const dome = Math.sqrt(1 - d);
        const i = row + (pxl & mask);
        const h = proud * dome;
        if (h <= height[i]!) continue;
        height[i] = h;
        tone[i] = shade * (0.82 + 0.18 * dome);
        rough[i] = polish;
      }
    }
  }
  const data = new Uint8Array(n * 4);
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const v = tone[i]!;
    sum += v;
    const g = srgb(v);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    data[i * 4 + 3] = byte(rough[i]!);
  }
  return { data, mean: sum / n, height };
}

/**
 * Turf like a model maker's flock: short fibres every way on dark ground,
 * tips lighter, in clumps a shade lighter or darker, some fibres a touch
 * warmer and some cooler. Fully matte.
 */
function grass(size: number): Tile & { height: Float32Array } {
  const n = size * size;
  const rnd = seeded(23);
  const mask = size - 1;
  const clump = softPoints(size, 16, rnd);
  const warmth = softPoints(size, 7, rnd);
  const height = new Float32Array(n);
  const tone = new Float32Array(n);
  const warm = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const r = rnd();
    const r2 = r * 7.31 - Math.floor(r * 7.31);
    height[i] = 0.25 * r;
    tone[i] = 0.34 + 0.12 * r2;
  }
  const scale = size / 1024;
  const count = Math.round(n * 0.13);
  for (let k = 0; k < count; k += 1) {
    const x0 = rnd() * size;
    const y0 = rnd() * size;
    const turn = rnd() * Math.PI * 2;
    const length = (3 + 6 * rnd()) * scale;
    const shade = (0.55 + 0.45 * rnd()) * (0.84 + 0.3 * clump(x0, y0));
    const lean = (warmth(x0, y0) - 0.5) * 0.12 + (rnd() - 0.5) * 0.08;
    const dx = Math.cos(turn);
    const dy = Math.sin(turn);
    for (let s = 0; s <= length; s += 1) {
      const t = s / length;
      const x = Math.floor(x0 + dx * s);
      const y = Math.floor(y0 + dy * s);
      const i = (y & mask) * size + (x & mask);
      const h = 0.45 + 0.55 * t;
      if (h < height[i]!) continue;
      height[i] = h;
      tone[i] = shade * (0.78 + 0.22 * t);
      warm[i] = lean;
    }
  }
  const data = new Uint8Array(n * 4);
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const v = tone[i]!;
    const w = warm[i]!;
    sum += v;
    data[i * 4] = srgb(v * (1 + w));
    data[i * 4 + 1] = srgb(v);
    data[i * 4 + 2] = srgb(v * (1 - w));
    data[i * 4 + 3] = 255;
  }
  return { data, mean: sum / n, height };
}

/**
 * Road paint: even, a touch smoother than the tarmac, the stones under it
 * showing faintly, with small chips worn through in places. Never worn so
 * much that a line is hard to read.
 */
function paint(size: number, under: Float32Array, underSize: number): Tile {
  const n = size * size;
  const rnd = seeded(31);
  const scuffed = softNoise(size, 10, rnd);
  const flecks = softNoise(size, 96, rnd);
  const k = underSize / size;
  let top = 0;
  for (let i = 0; i < under.length; i += 1) top = Math.max(top, under[i]!);
  const data = new Uint8Array(n * 4);
  let sum = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let h = 0;
      for (let j = 0; j < k; j += 1) {
        for (let m = 0; m < k; m += 1) {
          h += under[(y * k + j) * underSize + x * k + m]!;
        }
      }
      const stone = clamp01(h / (k * k) / Math.max(1e-6, top));
      const i = y * size + x;
      const worn =
        step(0.6, 0.72, scuffed[i]! * 0.55 + flecks[i]! * 0.45) *
        (rnd() < 0.55 ? 1 : 0.4);
      const v = (0.86 + 0.14 * stone) * (1 - 0.38 * worn);
      sum += v;
      const g = srgb(v);
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
      data[i * 4 + 3] = byte(0.7 + 0.08 * (1 - stone) + 0.15 * worn);
    }
  }
  return { data, mean: sum / n };
}

/**
 * The large soft tile: lighter and darker patches over tens of metres, so
 * no stretch of road or field shows its tile repeating. On tarmac the dark
 * patches are newer bitumen, a little smoother; on grass they are clumps a
 * shade warmer or cooler. Kept linear: these are amounts, not colours.
 */
function patches(size: number, kind: "tarmac" | "grass"): Tile {
  const n = size * size;
  const rnd = seeded(kind === "tarmac" ? 41 : 43);
  const broad = softNoise(size, 5, rnd);
  const middle = softNoise(size, 13, rnd);
  const small = softNoise(size, 37, rnd);
  const tint = softNoise(size, 4, rnd);
  const data = new Uint8Array(n * 4);
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const b = broad[i]!;
    const m = middle[i]!;
    const s = small[i]!;
    let r: number;
    let g: number;
    let bl: number;
    let rough = 1;
    if (kind === "tarmac") {
      const fresh = step(0.6, 0.68, b * 0.55 + m * 0.45);
      const v = 0.92 - 0.2 * fresh + 0.08 * (s - 0.5) + 0.06 * (m - 0.5);
      r = g = bl = v;
      rough = 1 - 0.14 * fresh;
    } else {
      const v = 0.86 + 0.1 * (b - 0.5) + 0.07 * (m - 0.5) + 0.04 * (s - 0.5);
      const w = (tint[i]! - 0.5) * 0.1;
      r = v * (1 + w);
      g = v;
      bl = v * (1 - w);
    }
    sum += g;
    data[i * 4] = byte(r);
    data[i * 4 + 1] = byte(g);
    data[i * 4 + 2] = byte(bl);
    data[i * 4 + 3] = byte(rough);
  }
  return { data, mean: sum / n };
}

/** Bumps worked out once, the first time they are asked for. */
function once(make: () => THREE.Texture): () => THREE.Texture {
  let made: THREE.Texture | null = null;
  return () => (made ??= make());
}

const gainOf = (mean: number) => new THREE.Color().setScalar(TONE / mean);

/**
 * The three surfaces, their tiles `px` across (a power of two), and whether
 * they will be asked for bumps. Where there is no page (the server), plain
 * tiles stand in, as the single grain did.
 */
export function boardSurfaces(
  px: number,
  bumps: boolean,
): Record<SurfaceKind, Surface> {
  if (typeof document === "undefined") {
    const plain = (): Surface => ({
      map: flatTile(230, 230, 230, 242),
      patches: flatTile(255, 255, 255, 255),
      patchMix: 0,
      patchScale: 1,
      gain: new THREE.Color(1, 1, 1),
      roughness: 1,
      normalScale: 0,
      relief: once(() => flatTile(128, 128, 255, 255)),
    });
    return { grass: plain(), tarmac: plain(), paint: plain() };
  }

  const road = tarmac(px);
  const field = grass(px);
  const lines = paint(px / 2, road.height, px);
  const roadPatches = patches(PATCH_PX, "tarmac");
  const fieldPatches = patches(PATCH_PX, "grass");

  // The heights are kept only until the bumps are made from them, and not
  // at all for a set that is never to have bumps (flat ones stand in).
  let roadHeight: Float32Array | null = bumps ? road.height : null;
  let fieldHeight: Float32Array | null = bumps ? field.height : null;
  const roadRelief = once(() => {
    const height = roadHeight ? blur(roadHeight, px, 1) : null;
    roadHeight = null;
    return tile(
      height
        ? normalsOf(height, px, 0.9)
        : new Uint8Array([128, 128, 255, 255]),
      height ? px : 1,
      false,
      TARMAC_SPAN,
    );
  });
  const fieldRelief = once(() => {
    const height = fieldHeight ? blur(fieldHeight, px, 1) : null;
    fieldHeight = null;
    return tile(
      height
        ? normalsOf(height, px, 1.4)
        : new Uint8Array([128, 128, 255, 255]),
      height ? px : 1,
      false,
      GRASS_SPAN,
    );
  });

  const roadPatchTile = tile(
    roadPatches.data,
    PATCH_PX,
    false,
    TARMAC_PATCH_SPAN,
  );
  const linePatchMix = 0.35;
  return {
    tarmac: {
      map: tile(road.data, px, true, TARMAC_SPAN),
      patches: roadPatchTile,
      patchMix: 1,
      patchScale: TARMAC_SPAN / TARMAC_PATCH_SPAN,
      gain: gainOf(road.mean * roadPatches.mean).multiplyScalar(TARMAC_LIFT),
      roughness: 1,
      normalScale: 0.55,
      relief: roadRelief,
    },
    grass: {
      map: tile(field.data, px, true, GRASS_SPAN),
      patches: tile(fieldPatches.data, PATCH_PX, false, GRASS_PATCH_SPAN),
      patchMix: 1,
      patchScale: GRASS_SPAN / GRASS_PATCH_SPAN,
      gain: gainOf(field.mean * fieldPatches.mean),
      roughness: 1,
      normalScale: 0.45,
      relief: fieldRelief,
    },
    paint: {
      map: tile(lines.data, px / 2, true, PAINT_SPAN),
      patches: roadPatchTile,
      patchMix: linePatchMix,
      patchScale: PAINT_SPAN / TARMAC_PATCH_SPAN,
      gain: gainOf(
        lines.mean * (1 - linePatchMix + linePatchMix * roadPatches.mean),
      ),
      roughness: 1,
      normalScale: 0.25,
      relief: roadRelief,
    },
  };
}

/** Every surface's material shares one program. */
export const SURFACE_PROGRAM = "board-surface";

/**
 * Lay the large soft tile over a surface's own: the colour darkens or
 * lightens by it, and the roughness follows both tiles' alpha.
 */
export function detail(surface: Surface) {
  const uniforms = {
    uPatches: { value: surface.patches },
    uPatchScale: { value: surface.patchScale },
    uPatchMix: { value: surface.patchMix },
  };
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D uPatches;\nuniform float uPatchScale;\nuniform float uPatchMix;",
      )
      .replace(
        "#include <map_fragment>",
        [
          "#include <map_fragment>",
          "vec4 patchTexel = mix(vec4(1.0), texture2D(uPatches, vMapUv * uPatchScale), uPatchMix);",
          "diffuseColor.rgb *= patchTexel.rgb;",
        ].join("\n"),
      )
      .replace(
        "#include <roughnessmap_fragment>",
        [
          "#include <roughnessmap_fragment>",
          "roughnessFactor *= sampledDiffuseColor.a * patchTexel.a;",
        ].join("\n"),
      );
  };
}
