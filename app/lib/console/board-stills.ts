/**
 * A school's board pictures, made in the browser of a DriveRush staff
 * member (owner, 2026-12-04: "a workflow that generates/publishes stills
 * when we create a new school", "a button in driverush admins dashboards").
 * A server has no GPU to draw the 3D table, a staff laptop does: the
 * console draws the board's cover scene in the page (`board-cover-scene.tsx`,
 * in the livery's paint), and when it has settled copies its canvas (the
 * table keeps its drawing buffer). From that one picture come the livery's
 * three stills:
 *
 *   poster_2400   the 3D still, 2400 x 1260 (the course card on a sharp screen)
 *   poster        the same at 1200 x 630 (`board-thumb.tsx`, `course-cover.tsx`)
 *   og            the board's social card for the school, 1200 x 630 JPEG
 *
 * They go to school-media named by content, as the rest of a livery does
 * (`livery-upload.ts`), and the console's action records them on the livery.
 */
import { uploadSchoolMedia } from "~/database/storage/school-media";
import type { TypedSupabaseClient } from "~/database/types";

import { contentName } from "./livery-upload";

/** The cover's own size (`COVER_SIZE`). */
export const CARD = { width: 1200, height: 630 } as const;

/** A copy of the drawn table, taken now. Throws when there is none yet. */
export function photographBoard(scene: HTMLElement): HTMLCanvasElement {
  const canvas = scene.querySelector("canvas");
  if (!canvas || canvas.width === 0) {
    throw new Error("The board has not drawn yet.");
  }
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext("2d")!.drawImage(canvas, 0, 0);
  return copy;
}

/** A picture to upload: its bytes and the name's ending. */
export type StillFile = { blob: Blob; ext: "webp" | "jpg" };

function encode(
  canvas: HTMLCanvasElement,
  type: "image/webp" | "image/jpeg",
  quality: number,
): Promise<StillFile> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("The picture could not be saved."));
        // A browser that cannot write WebP (Safari) hands back a PNG: JPEG then.
        if (type === "image/webp" && blob.type !== "image/webp") {
          return void encode(canvas, "image/jpeg", 0.86).then(resolve, reject);
        }
        resolve({ blob, ext: blob.type === "image/webp" ? "webp" : "jpg" });
      },
      type,
      quality,
    ),
  );
}

function sized(source: HTMLCanvasElement, width: number, height: number) {
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return out;
}

/** The social card's colours: the site's ink, rush and the flag's. */
const OG = {
  ink: "#0d0f14",
  paper: "#f6f4ee",
  rush: "#e5243b",
  green: "#1f8a3f",
  gold: "#e3a21a",
  amber: "#f2b01e",
} as const;

/**
 * The school's social card: the still across the whole card, the board's
 * words over a dark fade on the left, the flag's rule along the foot.
 */
async function socialCard(still: HTMLCanvasElement) {
  const { width: W, height: H } = CARD;
  const card = sized(still, W, H);
  const ctx = card.getContext("2d")!;
  const fade = ctx.createLinearGradient(0, 0, W * 0.62, 0);
  fade.addColorStop(0, "rgba(13,15,20,0.94)");
  fade.addColorStop(0.62, "rgba(13,15,20,0.72)");
  fade.addColorStop(1, "rgba(13,15,20,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, H);

  const display = '"Inter Tight", "Inter", system-ui, sans-serif';
  const body = '"Inter", system-ui, sans-serif';
  await Promise.all([
    document.fonts.load(`800 64px ${display}`),
    document.fonts.load(`italic 400 64px ${body}`),
  ]).catch(() => undefined);

  // The name, top left.
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 28px ${display}`;
  ctx.fillStyle = OG.paper;
  ctx.fillText("DRIVERUSH", 64, 84);
  const name = ctx.measureText("DRIVERUSH").width;
  ctx.fillStyle = OG.rush;
  ctx.fillText(".KE", 64 + name, 84);

  // The stamp, top right.
  ctx.font = `700 17px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const stamp = "FREE · NO SIGNUP";
  const sw = ctx.measureText(stamp).width + 28;
  ctx.fillStyle = OG.amber;
  ctx.fillRect(W - 64 - sw, 52, sw, 40);
  ctx.fillStyle = OG.ink;
  ctx.fillText(stamp, W - 64 - sw + 14, 78);

  // The words.
  ctx.fillStyle = OG.paper;
  ctx.font = `800 66px ${display}`;
  ctx.fillText("MODEL TOWN", 64, 300);
  ctx.fillText("BOARD.", 64, 364);
  const board = ctx.measureText("BOARD. ").width;
  ctx.font = `italic 400 66px ${body}`;
  ctx.fillStyle = OG.rush;
  ctx.fillText("Drive it.", 64 + board, 364);
  ctx.font = `400 25px ${body}`;
  ctx.fillStyle = "rgba(246,244,238,0.82)";
  ctx.fillText("Pick your lane, take the roundabout,", 64, 420);
  ctx.fillText("stop where the examiner asks.", 64, 454);

  // The flag's rule.
  [OG.ink, OG.rush, OG.green, OG.gold].forEach((colour, i) => {
    ctx.fillStyle = colour;
    ctx.fillRect((W / 4) * i, H - 12, W / 4, 12);
  });
  return card;
}

/** The three stills from one photograph of the table. */
export async function makeStills(photo: HTMLCanvasElement) {
  const big = sized(photo, CARD.width * 2, CARD.height * 2);
  const small = sized(photo, CARD.width, CARD.height);
  const [poster_2400, poster, og] = await Promise.all([
    encode(big, "image/webp", 0.82),
    encode(small, "image/webp", 0.82),
    socialCard(photo).then((card) => encode(card, "image/jpeg", 0.86)),
  ]);
  return { poster_2400, poster, og };
}

export type BoardStills = Awaited<ReturnType<typeof makeStills>>;

/** Uploads the stills (only what the bucket lacks); their paths, by key. */
export async function uploadStills(
  supabase: TypedSupabaseClient,
  schoolId: string,
  stills: BoardStills,
): Promise<Record<keyof BoardStills, string>> {
  const dir = `${schoolId}/livery`;
  const entries = await Promise.all(
    (Object.keys(stills) as (keyof BoardStills)[]).map(async (key) => {
      const { blob, ext } = stills[key];
      const name = await contentName(blob, `.${ext}`);
      const type = ext === "webp" ? "image/webp" : "image/jpeg";
      await uploadSchoolMedia(supabase, `${dir}/${name}`, blob, type);
      return [key, `${dir}/${name}`] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<keyof BoardStills, string>;
}
