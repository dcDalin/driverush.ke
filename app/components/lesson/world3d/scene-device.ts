/**
 * What this device can draw, asked once a visit, and where a lesson
 * scene's picture stands on its ladder (`SCENE_LADDER`). Shared by the
 * lesson's one canvas (`scene-host.tsx`) and each block's slot in it
 * (`world-canvas.tsx`).
 */
import {
  type BoardTier,
  type Device,
  saveSceneRung,
  sceneStartRung,
  tierFor,
} from "~/lib/board/quality";

export type Light = "day" | "dusk" | "night";

/**
 * What the phone can do, asked once a page from one throwaway drawing
 * surface, which is handed straight back (`WEBGL_lose_context`): phones
 * allow only a few at a time.
 */
let probed: { drawable: boolean; device: Device } | null = null;

export function probe(): { drawable: boolean; device: Device } {
  if (probed) return probed;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const device: Device = {
    memory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
  };
  let drawable = false;
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ??
      canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (gl) {
      drawable = true;
      try {
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        if (info) {
          device.renderer = String(
            gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
          );
        }
        device.maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
      } catch {
        // no answer: judged on the rest
      }
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    // no WebGL at all
  }
  return (probed = { drawable, device });
}

let tierOnce: BoardTier | null = null;

/** The phone's tier, read once a visit (`?tier=low|high` to force one). */
export function sceneTier(): BoardTier {
  if (tierOnce) return tierOnce;
  const forced = new URLSearchParams(location.search).get("tier");
  if (forced === "low" || forced === "high") return (tierOnce = forced);
  return (tierOnce = tierFor("auto", probe().device));
}

/** Whether this phone can draw a 3D scene at all. */
export function canDraw3d(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(location.search);
  if (params.get("scene") === "still") return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return false;
  return probe().drawable;
}

/**
 * Where the scenes stand on their ladder this visit: every scene of a
 * lesson starts where the last one settled. The first starts where scenes
 * or the board settled last time, or the device's floor.
 */
let rungNow: { tier: BoardTier; rung: number } | null = null;

export function sceneRung(tier: BoardTier): number {
  if (rungNow?.tier !== tier) {
    rungNow = { tier, rung: sceneStartRung(tier, probe().device) };
  }
  return rungNow.rung;
}

export function setSceneRung(tier: BoardTier, rung: number) {
  rungNow = { tier, rung };
  saveSceneRung(tier, rung);
}

export const SKY: Record<
  Light,
  { top: string; bottom: string; sun: number; amb: number; exposure: number }
> = {
  day: {
    top: "#8fb8e0",
    bottom: "#dfe8ee",
    sun: 2.6,
    amb: 0.55,
    exposure: 0.95,
  },
  dusk: {
    top: "#3c4a74",
    bottom: "#e7a26b",
    sun: 1.0,
    amb: 0.35,
    exposure: 0.8,
  },
  night: {
    top: "#070b16",
    bottom: "#1a2236",
    sun: 0.08,
    amb: 0.12,
    exposure: 0.9,
  },
};
