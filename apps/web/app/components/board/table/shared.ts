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
