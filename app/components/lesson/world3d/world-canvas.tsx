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
import { Environment, useProgress } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { LoadingPanel } from "~/components/brand/traffic-loader";
import { Button } from "~/components/ui/button";
import { type BoardTier, tierFor } from "~/lib/board/quality";
import { DevProbe } from "~/lib/three/dev-probe";
import { RoomLight } from "~/lib/three/room-light";
import { cn } from "~/lib/utils";

import { checkScene, WATCHING } from "./overlap-watch";
import { OvercastContext, SunContext } from "./scene-light";
import { SKY_FILES } from "./world-assets.gen";

/**
 * A scene gives up (its still picture shows) when its loading has stood
 * still this long: a slow line that is still bringing files in waits.
 */
const STALLED_MS = 20000;

export type Light = "day" | "dusk" | "night";

let tierOnce: BoardTier | null = null;

/** The phone's tier, read once a visit (`?tier=low|high` to force one). */
export function sceneTier(): BoardTier {
  if (tierOnce) return tierOnce;
  const forced = new URLSearchParams(location.search).get("tier");
  if (forced === "low" || forced === "high") return (tierOnce = forced);
  const nav = navigator as Navigator & { deviceMemory?: number };
  let renderer: string | undefined;
  let maxTexture: number | undefined;
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = info
        ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
        : undefined;
      maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    // no answer: judged on the rest
  }
  return (tierOnce = tierFor("auto", {
    memory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    renderer,
    maxTexture,
  }));
}

/** Whether this phone can draw a 3D scene at all. */
export function canDraw3d(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(location.search);
  if (params.get("scene") === "still") return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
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
  const [drawable, setDrawable] = React.useState(true);
  React.useEffect(() => {
    setDrawable(canDraw3d());
    setTier(sceneTier());
  }, []);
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
    if (state !== "loading") return;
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
  }, [state, attempt]);

  const sky = SKY[light];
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
  return (
    <div
      className={cn("relative overflow-hidden", className)}
      role="img"
      aria-label={label}
      style={{
        background: `linear-gradient(${sky.top}, ${sky.bottom})`,
      }}
    >
      {tier === null ? null : (
        <Canvas
          key={attempt}
          frameloop={live && state === "ready" ? "always" : "demand"}
          dpr={tier === "high" ? [1, 1.75] : [1, 1.25]}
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
          <Lights light={light} tier={tier}>
            <React.Suspense fallback={null}>
              {tier === "high" ? <SkyLight light={light} /> : null}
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
  tier,
  children,
}: {
  light: Light;
  tier: BoardTier;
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
  const shadows = tier === "high";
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
          castShadow={shadows}
          shadow-mapSize={[2048, 2048]}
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
        {tier === "high" ? null : (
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
