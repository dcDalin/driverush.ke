/**
 * The frame's brass plate with a sponsoring school's logo engraved on it
 * (`sponsoredPlate`): used by the table (`table/table-top.tsx`) and the
 * sponsor tool's preview. The logo comes from Supabase Storage, loaded with
 * CORS, so the canvas that engraves it may read it.
 */
import * as THREE from "three";

// ---- brass plates ---------------------------------------------------------------

/** The plate's size in metres, without and with a school's logo on it. */
export const PLATE = { width: 15, depth: 2.7, sponsoredWidth: 26 } as const;

function brass(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const shine = ctx.createLinearGradient(0, 0, 0, h);
  shine.addColorStop(0, "#e9cf86");
  shine.addColorStop(0.5, "#b8923c");
  shine.addColorStop(1, "#d8bb6a");
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#6b5220";
  ctx.lineWidth = h * 0.05;
  ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
}

/**
 * The frame's plate with a school's logo engraved beside the board's name:
 * the logo is cut into the brass (dark, with a lit lower edge), never printed
 * in colour, so it reads as part of the table.
 */
export function sponsoredPlate(logo: HTMLImageElement): THREE.CanvasTexture {
  const h = 320;
  const w = Math.round((h * PLATE.sponsoredWidth) / PLATE.depth);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  if (!ctx) return texture;

  brass(ctx, w, h);
  const split = w * 0.56;
  ctx.fillStyle = "#3d2f12";
  ctx.font = `bold ${Math.round(h * 0.4)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("MODEL TOWN BOARD", split / 2 + h * 0.06, h * 0.52);
  ctx.fillRect(split, h * 0.2, h * 0.025, h * 0.6);

  // The logo, fitted to the right-hand part.
  const room = {
    x: split + h * 0.2,
    y: h * 0.16,
    w: w - split - h * 0.4,
    h: h * 0.68,
  };
  const k = Math.min(room.w / logo.width, room.h / logo.height);
  const lw = logo.width * k;
  const lh = logo.height * k;
  const lx = room.x + (room.w - lw) / 2;
  const ly = room.y + (room.h - lh) / 2;
  const cut = (colour: string) => {
    const c = document.createElement("canvas");
    c.width = Math.ceil(lw);
    c.height = Math.ceil(lh);
    const g = c.getContext("2d");
    if (!g) return c;
    g.drawImage(logo, 0, 0, lw, lh);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = colour;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  };
  ctx.drawImage(cut("rgba(255, 244, 205, 0.7)"), lx, ly + 2);
  ctx.drawImage(cut("#3d2f12"), lx, ly);
  texture.needsUpdate = true;
  return texture;
}
