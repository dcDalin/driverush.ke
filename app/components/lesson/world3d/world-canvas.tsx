/**
 * The canvas a theory scene is drawn on, and its gate: the scene stays
 * hidden behind the traffic-light loader until it is complete (every
 * model, paint and texture loaded, its shaders compiled, a frame drawn),
 * then fades in and only then may its clock run (`onReady`). If it is not
 * up in time, or the phone cannot draw it, the block shows its still
 * picture instead (`fallback`).
 *
 * Light: a soft sky from the scene's own environment (a real sky's
 * picture on a phone that can afford it, else a studio room drawn once:
 * `RoomLight`), one sun with real shadows on a phone that can afford them,
 * and a little haze toward the horizon. All of it JSX the canvas owns.
 */
import {
  Environment,
  PerformanceMonitor,
  useProgress,
} from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { LoadingPanel } from "~/components/brand/traffic-loader";
import { Button } from "~/components/ui/button";
import {
  type BoardTier,
  type Device,
  saveSceneRung,
  sceneRungAt,
  sceneStartRung,
  sceneStepDown,
  tierFor,
} from "~/lib/board/quality";
import { DevProbe } from "~/lib/three/dev-probe";
import { RoomLight } from "~/lib/three/room-light";
import { cn } from "~/lib/utils";

import { SceneParkedContext } from "../lesson-runtime";
import { checkScene, WATCHING } from "./overlap-watch";
import { OvercastContext, SunContext } from "./scene-light";
import { SKY_FILES } from "./world-assets.gen";

/**
 * A scene gives up (its still picture shows) when its loading has stood
 * still this long: a slow line that is still bringing files in waits.
 */
const STALLED_MS = 20000;

export type Light = "day" | "dusk" | "night";

/**
 * What the phone can do, asked once a page from one throwaway drawing
 * surface, which is handed straight back (`WEBGL_lose_context`): phones
 * allow only a few at a time, and a lesson has many scenes.
 */
let probed: { drawable: boolean; device: Device } | null = null;

function probe(): { drawable: boolean; device: Device } {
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
 * Where the scenes stand on their ladder this visit (`SCENE_LADDER`): every
 * scene of a lesson starts where the last one settled. The first starts
 * where scenes or the board settled last time, or the device's floor.
 */
let rungNow: { tier: BoardTier; rung: number } | null = null;

function sceneRung(tier: BoardTier): number {
  if (rungNow?.tier !== tier) {
    rungNow = { tier, rung: sceneStartRung(tier, probe().device) };
  }
  return rungNow.rung;
}

function setSceneRung(tier: BoardTier, rung: number) {
  rungNow = { tier, rung };
  saveSceneRung(tier, rung);
}

const SKY: Record<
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

export type WorldCanvasProps = {
  /** For a screen reader: what the picture shows. */
  label: string;
  light?: Light;
  /** The scene is moving: draw every frame (else only on change). */
  live: boolean;
  /** Called once the scene is complete and shown. */
  onReady?: () => void;
  /** Called if the scene will not be drawn (no WebGL, or it gave up). */
  onFail?: () => void;
  /** Shown if the scene cannot be drawn or is not ready in time. */
  fallback?: React.ReactNode;
  className?: string;
  children: (tier: BoardTier) => React.ReactNode;
};

export function WorldCanvas({
  label,
  light = "day",
  live,
  onReady,
  onFail,
  fallback,
  className,
  children,
}: WorldCanvasProps) {
  const [state, setState] = React.useState<"loading" | "ready" | "failed">(
    "loading",
  );
  // Decided after the first render: the server, and the browser's first
  // pass, draw only the loader (they must match).
  const [tier, setTier] = React.useState<BoardTier | null>(null);
  const [rung, setRung] = React.useState(0);
  const [drawable, setDrawable] = React.useState(true);
  React.useEffect(() => {
    setDrawable(canDraw3d());
    const found = sceneTier();
    setTier(found);
    setRung(sceneRung(found));
  }, []);
  // Too slow while it plays (drei's `PerformanceMonitor`): one step down
  // the ladder, the shadows first and the sharpness last, kept for the
  // scenes after it and the next visit.
  const onSlow = React.useCallback(() => {
    if (!tier) return;
    const next = sceneStepDown(tier, rung);
    if (next === rung) return;
    setSceneRung(tier, next);
    setRung(next);
  }, [tier, rung]);
  // A finished block out of sight gives its drawing surface back and shows
  // its still; shown again, the scene is set up afresh behind the loader.
  const parked = React.use(SceneParkedContext);
  React.useEffect(() => {
    if (parked) setState((s) => (s === "failed" ? s : "loading"));
  }, [parked]);
  // The phone took the drawing surface back (too many at once, or the GPU
  // reset): the still, never a blank box.
  const lost = React.useCallback(() => setState("failed"), []);
  const ready = React.useCallback(() => {
    setState((s) => (s === "loading" ? "ready" : s));
  }, []);
  React.useEffect(() => {
    if (state === "ready") onReady?.();
    if (state === "failed" || !drawable) onFail?.();
  }, [state, drawable, onReady, onFail]);
  const [attempt, setAttempt] = React.useState(0);
  // Every file that arrives (drei's `useProgress` store, which hears
  // three's loaders; listened to, not rendered from: a file arriving draws
  // nothing here) resets the wait, and a hidden tab (which draws no frames)
  // does not count it at all.
  React.useEffect(() => {
    if (state !== "loading" || parked) return;
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      timer = window.setTimeout(() => setState("failed"), STALLED_MS);
    };
    wait();
    const unhear = useProgress.subscribe(wait);
    document.addEventListener("visibilitychange", wait);
    return () => {
      unhear();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [state, attempt, parked]);

  const sky = SKY[light];
  if (parked && state !== "failed" && drawable) {
    return (
      <div
        className={cn("relative overflow-hidden", className)}
        role="img"
        aria-label={label}
      >
        {fallback}
      </div>
    );
  }
  if (state === "failed" || !drawable) {
    return (
      <div
        className={cn("relative overflow-hidden", className)}
        role="img"
        aria-label={label}
      >
        {fallback ??
          (drawable ? (
            <div className="absolute inset-0 grid place-items-center gap-3 p-6 text-center">
              <p className="text-sm text-muted-foreground">
                The scene did not load.
              </p>
              <Button
                variant="paper"
                onClick={() => {
                  setState("loading");
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </Button>
            </div>
          ) : null)}
      </div>
    );
  }
  const step = tier === null ? null : sceneRungAt(tier, rung);
  const playing = live && state === "ready";
  return (
    <div
      // ph-no-capture: session replay records only the board's canvas
      // (`posthog.ts`); it would blank this one, and costs a cheap phone.
      className={cn("ph-no-capture relative overflow-hidden", className)}
      role="img"
      aria-label={label}
      style={{
        background: `linear-gradient(${sky.top}, ${sky.bottom})`,
      }}
    >
      {tier === null || step === null ? null : (
        <Canvas
          key={attempt}
          frameloop={playing ? "always" : "demand"}
          dpr={[1, step.dpr]}
          // PCF: "soft" is deprecated in three r184 (docs/3d.md, rule 9).
          shadows={tier === "high" ? { type: THREE.PCFShadowMap } : false}
          camera={{ fov: 30, near: 0.5, far: 600, position: [0, 30, 40] }}
          gl={{
            antialias: tier === "high",
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: sky.exposure,
          }}
          onError={() => setState("failed")}
          style={{
            position: "absolute",
            inset: 0,
            opacity: state === "ready" ? 1 : 0,
            transition: "opacity 320ms ease-out",
          }}
          aria-hidden
        >
          <DevProbe name="scene" />
          <LostContext onLost={lost} />
          {/* Measured only while it plays: a still scene draws on demand,
              and its few frames would read as a slow phone. */}
          {playing ? <PerformanceMonitor onDecline={onSlow} /> : null}
          <Lights light={light} shadow={step.shadow} sky={step.sky}>
            <React.Suspense fallback={null}>
              {step.sky ? <SkyLight light={light} /> : null}
              {children(tier)}
              <Ready onReady={ready} />
              {WATCHING ? <OverlapWatch label={label} /> : null}
            </React.Suspense>
          </Lights>
        </Canvas>
      )}
      {state === "loading" ? (
        <div className="absolute inset-0 grid place-items-center bg-surface/70">
          <LoadingPanel label="Setting up the scene" size="md" />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Mounted with the scene's contents inside one Suspense: it runs once
 * everything has loaded. Compiles every shader the scene needs (no hitch
 * on the first frame), draws once, waits two frames, then says ready.
 */
function Ready({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  React.useEffect(() => {
    let gone = false;
    const done = () => {
      if (!gone) onReady();
    };
    const compile = gl.compileAsync
      ? gl.compileAsync(scene, camera)
      : Promise.resolve(gl.compile(scene, camera));
    void compile
      .catch(() => undefined)
      .then(() => {
        invalidate();
        requestAnimationFrame(() => {
          invalidate();
          requestAnimationFrame(done);
        });
      });
    return () => {
      gone = true;
    };
  }, [gl, scene, camera, invalidate, onReady]);
  return null;
}

/** Says when the phone takes the canvas's drawing surface away. */
function LostContext({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl);
  React.useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [gl, onLost]);
  return null;
}

/** Rain's grey: the haze, and how much the sun and sky dim behind cloud. */
const OVERCAST = { fog: "#aab1b7", sun: 0.32, sky: 0.85 } as const;

/**
 * The scene's own light, as JSX: the sky's hemisphere, one sun (its target
 * a ref), the haze, and on a phone that cannot afford a real sky's
 * picture, a studio room drawn once into the environment (`RoomLight`).
 * Rain clouds them over while it falls (`OvercastContext`).
 */
function Lights({
  light,
  shadow,
  sky: skyLit,
  children,
}: {
  light: Light;
  /** The sun's shadow picture, or 0 for none: the ladder's say. */
  shadow: number;
  /** A real sky's picture lights the scene (`SkyLight`), not the room. */
  sky: boolean;
  children: React.ReactNode;
}) {
  const sky = SKY[light];
  const [clouds, setClouds] = React.useState(0);
  const overcast = clouds > 0;
  const change = React.useCallback(
    (by: 1 | -1) => setClouds((n) => Math.max(0, n + by)),
    [],
  );
  const sun = React.useRef<THREE.DirectionalLight>(null!);
  const target = React.useRef<THREE.Object3D>(null!);
  React.useLayoutEffect(() => {
    sun.current.target = target.current;
  }, []);
  const invalidate = useThree((s) => s.invalidate);
  // A step down the ladder: a smaller shadow picture, or none. The old one
  // is let go, so the next frame makes it at the new size (as the board's).
  React.useLayoutEffect(() => {
    const sunLight = sun.current;
    if (shadow > 0 && sunLight.shadow.mapSize.x !== shadow) {
      sunLight.shadow.mapSize.set(shadow, shadow);
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
    }
    invalidate();
  }, [shadow, invalidate]);
  return (
    <OvercastContext value={change}>
      <SunContext value={sun}>
        <fog
          attach="fog"
          args={[overcast ? OVERCAST.fog : sky.bottom, 70, 240]}
        />
        <hemisphereLight
          args={[sky.top, "#5a5446", sky.amb * (overcast ? OVERCAST.sky : 1)]}
        />
        <directionalLight
          ref={sun}
          color={
            light === "dusk"
              ? "#ffc58f"
              : light === "night"
                ? "#8fa3ff"
                : "#fff6e8"
          }
          intensity={sky.sun * (overcast ? OVERCAST.sun : 1)}
          // Afternoon sun from over the far side, so shadows fall toward the
          // camera's left.
          position={[-30, 45, -25]}
          castShadow={shadow > 0}
          shadow-camera-left={-45}
          shadow-camera-right={45}
          shadow-camera-top={45}
          shadow-camera-bottom={-45}
          shadow-camera-near={1}
          shadow-camera-far={160}
          shadow-bias={-0.0004}
          shadow-normalBias={0.03}
        />
        <object3D ref={target} />
        {/* A phone that can afford it is lit by a real sky (`SkyLight`); the
          rest by a soft studio light drawn once in the page. */}
        {skyLit ? null : (
          <RoomLight
            intensity={light === "night" ? 0.08 : light === "dusk" ? 0.35 : 0.6}
          />
        )}
        {children}
      </SunContext>
    </OvercastContext>
  );
}

/** A real sky's light (Poly Haven's HDRIs, CC0) on everything in the scene. */
function SkyLight({ light }: { light: Light }) {
  return (
    <Environment
      files={SKY_FILES[light].src}
      environmentIntensity={
        light === "night" ? 0.35 : light === "dusk" ? 0.7 : 0.85
      }
    />
  );
}

/** Development only: no two things drawn inside each other (`overlap-watch.ts`). */
function OverlapWatch({ label }: { label: string }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  useFrame(({ camera }) => {
    // Named by its block where it has one (two blocks can share a label).
    const block = gl.domElement
      .closest("[data-still-key]")
      ?.getAttribute("data-still-key");
    checkScene(
      scene,
      camera,
      block ?? label,
      performance.now() / 1000,
      Number(gl.domElement.style.opacity || 1) < 0.4,
    );
  });
  return null;
}
