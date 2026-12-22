/**
 * What the table's pieces share: its measurements, the sun, and the small
 * pictures painted in code (wood, the floor, brass, the soft shadow under a
 * car). Each picture is painted once, the first time a piece asks for it,
 * and shared by every piece and every car for the life of the page: the
 * pieces mount it with `dispose={null}`, so no one piece frees it for the
 * rest (docs/3d.md, rule 2).
 */
import { BOUNDS } from "@workspace/board-core/full-board";
import * as THREE from "three";

export const BOARD_W = BOUNDS.x1 - BOUNDS.x0;
export const BOARD_H = BOUNDS.z1 - BOUNDS.z0;
export const CX = (BOUNDS.x0 + BOUNDS.x1) / 2;
export const CZ = (BOUNDS.z0 + BOUNDS.z1) / 2;
/** The wooden frame round the board, and the table top showing beyond it. */
export const FRAME = 3.6;
export const MARGIN = 6;

export const ROOM_COLOUR = "#4f4c47";
export const VFOV = 32;
export const DEG = Math.PI / 180;

/** Where the sun stands from the spot it is aimed at: over the left shoulder. */
export const SUN_OFFSET = new THREE.Vector3(-150, 210, 120);
/** The light's own left-to-right and bottom-to-top, for lining its shadows up. */
export const SUN_RIGHT = new THREE.Vector3()
  .crossVectors(new THREE.Vector3(0, 1, 0), SUN_OFFSET)
  .normalize();
export const SUN_UP = new THREE.Vector3()
  .crossVectors(SUN_OFFSET, SUN_RIGHT)
  .normalize();
/** Half the width of the shadow picture when it covers the whole table. */
export const SHADOW_REACH = Math.max(BOARD_W, BOARD_H) / 2 + 40;
/**
 * The sizes the shadow picture is fitted to, in metres from its middle. The
 * closer the view, the less ground the same picture covers and the sharper a
 * car's shadow is. Fixed steps, so the shadows don't crawl as the view zooms.
 */
export const SHADOW_STEPS = [28, 40, 56, 80, 112];
/** How much of the sun's slant the painted floor shadow is shifted by. */
export const FLOOR_SHADOW_SHIFT = (62 / SUN_OFFSET.y) * 0.6;
/** How much of the floor shadow, from its middle, is fully dark. */
export const FLOOR_SHADOW_CORE = 0.5;

/** The whole table, frame and all, for framing it (`fitToBox`). */
export const TABLE_BOX = new THREE.Box3(
  new THREE.Vector3(BOUNDS.x0 - FRAME, -1, BOUNDS.z0 - FRAME),
  new THREE.Vector3(BOUNDS.x1 + FRAME, 3, BOUNDS.z1 + FRAME),
);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
export const ease = (t: number) => t * t * (3 - 2 * t);

// ---- pictures painted in code --------------------------------------------------

export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/**
 * A picture painted on a canvas. Where there is no page (the tests, in
 * Node) it is a plain grey square, so a scene still builds.
 */
export function paintTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat?: [number, number],
): THREE.Texture {
  let texture: THREE.Texture;
  if (typeof document === "undefined") {
    texture = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx);
    texture = new THREE.CanvasTexture(canvas);
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  return texture;
}

const painted = new Map<string, THREE.Texture>();
/** One shared picture per name, painted the first time it is asked for. */
export function sharedPicture(name: string, make: () => THREE.Texture) {
  let texture = painted.get(name);
  if (!texture) {
    texture = make();
    painted.set(name, texture);
  }
  return texture;
}

/** Planked wood: a base colour, darker seams, and grain running along it. */
export function woodTexture(
  base: string,
  dark: string,
  planks: number,
  seed: number,
  repeat?: [number, number],
) {
  return paintTexture(
    512,
    512,
    (ctx) => {
      const size = 512;
      const rnd = seeded(seed);
      const width = size / planks;
      for (let p = 0; p < planks; p += 1) {
        ctx.fillStyle = base;
        ctx.fillRect(p * width, 0, width, size);
        ctx.fillStyle =
          rnd() > 0.5 ? "rgba(255,235,200,0.08)" : "rgba(0,0,0,0.07)";
        ctx.fillRect(p * width, 0, width, size);
        ctx.save();
        ctx.beginPath();
        ctx.rect(p * width, 0, width, size);
        ctx.clip();
        const sway = (rnd() - 0.5) * 18;
        ctx.strokeStyle = dark;
        for (let i = 0; i < 36; i += 1) {
          ctx.globalAlpha = 0.05 + rnd() * 0.15;
          ctx.lineWidth = 0.5 + rnd() * 2;
          const x = p * width + rnd() * width;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(
            x + sway * rnd(),
            size * 0.33,
            x - sway * rnd(),
            size * 0.66,
            x + (rnd() - 0.5) * 8,
            size,
          );
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = dark;
        ctx.fillRect(p * width, 0, 1.2, size);
        ctx.globalAlpha = 1;
      }
    },
    repeat,
  );
}

/** Metres of kerb one kerb-stone picture covers along the kerb: four stones. */
export const KERB_TILE = 4;
/** Metres one picture covers across, unfolded over the top and both faces. */
export const KERB_ACROSS = 1;
/** Mid grey in a bump map: neither raised nor sunk. */
const LEVEL = 128;

/**
 * Where each stone's worn paint, chips and pores are, laid out once so the
 * colour and the bump agree.
 */
type KerbStone = {
  /** A little lighter or darker than the next, painted on another day. */
  tone: number;
  /** Patches where the paint has worn to the concrete: centre, size, in px. */
  wear: { x: number; y: number; rx: number; ry: number; turn: number }[];
};

const KERB_W = 1024;
const KERB_H = 256;
const STONE = KERB_W / KERB_TILE;

function kerbStones(): KerbStone[] {
  const rnd = seeded(83);
  return Array.from({ length: KERB_TILE }, () => {
    const wear: KerbStone["wear"] = [];
    const patches = 4 + Math.floor(rnd() * 5);
    for (let i = 0; i < patches; i += 1) {
      // mostly on the arrises, where tyres and feet scuff it (the top's
      // edges sit a quarter of the way in from each side of the picture)
      const edge = rnd() < 0.7;
      const y = edge
        ? (rnd() < 0.5 ? 0.25 : 0.75) * KERB_H + (rnd() - 0.5) * 22
        : rnd() * KERB_H;
      wear.push({
        x: rnd() * STONE,
        y,
        rx: 8 + rnd() * (edge ? 58 : 20),
        ry: 4 + rnd() * (edge ? 14 : 10),
        turn: (rnd() - 0.5) * 0.5,
      });
    }
    return { tone: rnd() - 0.5, wear };
  });
}

/**
 * An uneven blot, for worn paint: an ellipse with a ragged edge, the same
 * edge every time for the same patch (the colour and the bump agree).
 */
function blot(ctx: CanvasRenderingContext2D, w: KerbStone["wear"][number]) {
  const rnd = seeded(1 + Math.round(w.x * 7 + w.y * 13));
  ctx.beginPath();
  const steps = 14;
  for (let k = 0; k <= steps; k += 1) {
    const a = (k / steps) * Math.PI * 2;
    const r = 0.65 + rnd() * 0.5;
    const px = Math.cos(a) * w.rx * r;
    const py = Math.sin(a) * w.ry * r;
    const x = w.x + px * Math.cos(w.turn) - py * Math.sin(w.turn);
    const y = w.y + px * Math.sin(w.turn) + py * Math.cos(w.turn);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Painted concrete kerb stones, as on a Kenyan road: precast stones a metre
 * long, butted with dark joints and rolled over with road paint that has
 * worn to the grey concrete on the arrises, with pores and grit showing
 * through and road dust at the foot. `KERB_TILE` metres along (u) by
 * `KERB_ACROSS` across (v); the kerbs' own coordinates lay it along them.
 * `paints` colours the stones in turn: one for the yellow kerbs, white and
 * black for the kerbs round the grass.
 */
export function kerbStoneTexture(paints: readonly string[]) {
  const stones = kerbStones();
  const texture = paintTexture(KERB_W, KERB_H, (ctx) => {
    const rnd = seeded(97);
    stones.forEach((stone, i) => {
      const x0 = i * STONE;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, STONE, KERB_H);
      ctx.clip();
      ctx.translate(x0, 0);
      ctx.fillStyle = paints[i % paints.length]!;
      ctx.fillRect(0, 0, STONE, KERB_H);
      // this stone's coat: fresher or more faded than its neighbour
      ctx.fillStyle =
        stone.tone > 0
          ? `rgba(255,236,190,${stone.tone * 0.3})`
          : `rgba(90,55,0,${-stone.tone * 0.3})`;
      ctx.fillRect(0, 0, STONE, KERB_H);
      // the paint's mottle: soft blotches lighter and darker
      for (let k = 0; k < 60; k += 1) {
        const x = rnd() * STONE;
        const y = rnd() * KERB_H;
        const r = 6 + rnd() * 30;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const dark = rnd() < 0.55;
        g.addColorStop(
          0,
          dark ? "rgba(120,70,0,0.10)" : "rgba(255,240,170,0.10)",
        );
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // the roller's streaks, along the kerb
      for (let k = 0; k < 40; k += 1) {
        ctx.strokeStyle =
          rnd() < 0.5 ? "rgba(255,230,150,0.10)" : "rgba(110,65,0,0.08)";
        ctx.lineWidth = 0.6 + rnd() * 1.6;
        const y = rnd() * KERB_H;
        ctx.beginPath();
        ctx.moveTo(rnd() * STONE * 0.3, y);
        ctx.lineTo(STONE * (0.7 + rnd() * 0.3), y + (rnd() - 0.5) * 4);
        ctx.stroke();
      }
      // paint worn to the concrete, speckled with grit
      for (const w of stone.wear) {
        ctx.fillStyle = "#9b968a";
        blot(ctx, w);
        ctx.fill();
        ctx.save();
        ctx.clip();
        for (let k = 0; k < (w.rx * w.ry) / 6; k += 1) {
          ctx.fillStyle =
            rnd() < 0.5 ? "rgba(40,36,30,0.35)" : "rgba(230,226,214,0.35)";
          ctx.fillRect(
            w.x - w.rx + rnd() * w.rx * 2,
            w.y - w.ry + rnd() * w.ry * 2,
            1 + rnd() * 1.5,
            1 + rnd() * 1.5,
          );
        }
        ctx.restore();
        // the paint's torn edge round it
        ctx.strokeStyle = "rgba(95,60,0,0.35)";
        ctx.lineWidth = 1;
        blot(ctx, w);
        ctx.stroke();
      }
      // pores and grit through the paint
      for (let k = 0; k < 1400; k += 1) {
        ctx.fillStyle =
          rnd() < 0.7 ? "rgba(70,42,0,0.30)" : "rgba(255,246,210,0.30)";
        const size = rnd() < 0.9 ? 1 : 2;
        ctx.fillRect(rnd() * STONE, rnd() * KERB_H, size, size);
      }
      // the joint: a dark gap, the paint thin and dirty either side of it
      const shade = ctx.createLinearGradient(0, 0, 10, 0);
      shade.addColorStop(0, "rgba(60,38,0,0.45)");
      shade.addColorStop(1, "rgba(60,38,0,0)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 10, KERB_H);
      const shade2 = ctx.createLinearGradient(STONE, 0, STONE - 10, 0);
      shade2.addColorStop(0, "rgba(60,38,0,0.45)");
      shade2.addColorStop(1, "rgba(60,38,0,0)");
      ctx.fillStyle = shade2;
      ctx.fillRect(STONE - 10, 0, 10, KERB_H);
      ctx.fillStyle = "#2c261d";
      ctx.fillRect(0, 0, 3, KERB_H);
      ctx.fillRect(STONE - 2.5, 0, 2.5, KERB_H);
      // a chipped corner at the joint, on an arris
      for (const y of [0.25 * KERB_H, 0.75 * KERB_H]) {
        if (rnd() < 0.5) continue;
        ctx.fillStyle = "#8c877b";
        ctx.beginPath();
        const right = rnd() < 0.5;
        const cx = right ? STONE : 0;
        ctx.moveTo(cx, y - 4 - rnd() * 6);
        ctx.lineTo(cx + (right ? -1 : 1) * (6 + rnd() * 8), y);
        ctx.lineTo(cx, y + 4 + rnd() * 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    });
    // road dust at the foot of both faces (the picture's top and bottom)
    for (const [from, to] of [
      [0, 26],
      [KERB_H, KERB_H - 26],
    ] as const) {
      const dust = ctx.createLinearGradient(0, from, 0, to);
      dust.addColorStop(0, "rgba(70,58,40,0.7)");
      dust.addColorStop(1, "rgba(70,58,40,0)");
      ctx.fillStyle = dust;
      ctx.fillRect(0, Math.min(from, to), KERB_W, 26);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** The kerb stones' relief, for `bumpMap`: sunk joints, worn paint, pores. */
export function kerbBumpTexture() {
  const stones = kerbStones();
  const texture = paintTexture(KERB_W, KERB_H, (ctx) => {
    const rnd = seeded(101);
    const level = (v: number) => `rgb(${v},${v},${v})`;
    ctx.fillStyle = level(LEVEL);
    ctx.fillRect(0, 0, KERB_W, KERB_H);
    stones.forEach((stone, i) => {
      ctx.save();
      ctx.translate(i * STONE, 0);
      // concrete is a little rough under the paint
      for (let k = 0; k < 2600; k += 1) {
        ctx.fillStyle = level(LEVEL + Math.round((rnd() - 0.5) * 60));
        const size = 1 + Math.floor(rnd() * 3);
        ctx.fillRect(rnd() * STONE, rnd() * KERB_H, size, size);
      }
      // the paint is a coat: where it wore off, the stone sits lower
      for (const w of stone.wear) {
        ctx.fillStyle = level(LEVEL - 26);
        blot(ctx, w);
        ctx.fill();
      }
      // pores
      for (let k = 0; k < 500; k += 1) {
        ctx.fillStyle = level(40 + Math.round(rnd() * 50));
        ctx.fillRect(rnd() * STONE, rnd() * KERB_H, 1 + rnd() * 1.5, 1);
      }
      // the joint, sunk, its edges rounded off
      const edge = ctx.createLinearGradient(0, 0, 8, 0);
      edge.addColorStop(0, level(30));
      edge.addColorStop(1, level(LEVEL));
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, 8, KERB_H);
      const edge2 = ctx.createLinearGradient(STONE, 0, STONE - 8, 0);
      edge2.addColorStop(0, level(30));
      edge2.addColorStop(1, level(LEVEL));
      ctx.fillStyle = edge2;
      ctx.fillRect(STONE - 8, 0, 8, KERB_H);
      ctx.restore();
    });
  });
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** A classroom floor: big speckled tiles with dark joints. */
export function floorTexture() {
  return paintTexture(
    256,
    256,
    (ctx) => {
      const size = 256;
      const rnd = seeded(41);
      ctx.fillStyle = "#807d78";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 900; i += 1) {
        ctx.fillStyle =
          rnd() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.12)";
        ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
      }
      ctx.fillStyle = "#44423f";
      ctx.fillRect(0, 0, size, 2);
      ctx.fillRect(0, 0, 2, size);
    },
    [30, 30],
  );
}

/** The frame's brass plate, with the board's name. */
export function plateTexture() {
  return paintTexture(512, 96, (ctx) => {
    const shine = ctx.createLinearGradient(0, 0, 0, 96);
    shine.addColorStop(0, "#e9cf86");
    shine.addColorStop(0.5, "#b8923c");
    shine.addColorStop(1, "#d8bb6a");
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = "#6b5220";
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 500, 84);
    ctx.fillStyle = "#3d2f12";
    ctx.font = "bold 40px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MODEL TOWN BOARD", 256, 50);
  });
}

/** A soft dark patch for under a car. */
export function blobTexture() {
  return paintTexture(64, 128, (ctx) => {
    ctx.scale(1, 2);
    const fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    fade.addColorStop(0, "rgba(0,0,0,0.55)");
    fade.addColorStop(0.6, "rgba(0,0,0,0.34)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/**
 * The table's shadow on the floor: dark under the table, fading out well
 * beyond it. Painted once, so the sun's own shadows can be spent on the board.
 */
export function floorShadowTexture() {
  const size = 96;
  return paintTexture(size, size, (ctx) => {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const px = Math.abs(((x + 0.5) / size) * 2 - 1);
        const pz = Math.abs(((y + 0.5) / size) * 2 - 1);
        const d = Math.hypot(
          Math.max(0, px - FLOOR_SHADOW_CORE),
          Math.max(0, pz - FLOOR_SHADOW_CORE),
        );
        const t = Math.min(1, d / (1 - FLOOR_SHADOW_CORE));
        const fade = 1 - t * t * (3 - 2 * t);
        image.data[(y * size + x) * 4 + 3] = Math.round(255 * fade);
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

/** Bright at the foot and gone at the top, for the light round the finish. */
export function fadeTexture() {
  return paintTexture(4, 64, (ctx) => {
    const fade = ctx.createLinearGradient(0, 64, 0, 0);
    fade.addColorStop(0, "#ffffff");
    fade.addColorStop(0.5, "#5a5a5a");
    fade.addColorStop(1, "#000000");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 4, 64);
  });
}

/** True where the learner has asked for less motion. Read once, in an effect. */
export function prefersCalm(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
