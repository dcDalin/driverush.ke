/**
 * The lesson's one canvas (`scene-host.tsx` says why there is one): the
 * device's rung, the light, the sky, the shader warm-up (`Ready`), a lost
 * surface, and a boundary so a file that fails takes down one scene, never
 * the lesson. Loaded lazily with three.js, once a scene asks for it.
 */
import {
  Environment,
  PerformanceMonitor,
  useEnvironment,
} from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { takeFailedFiles } from "@workspace/board-3d/loaders";
import { RoomLight } from "@workspace/board-3d/room-light";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import {
  type BoardTier,
  fpsSummary,
  sceneRungAt,
  sceneStepDown,
  sceneStepUp,
} from "~/lib/board/quality";
import { DevProbe } from "~/lib/three/dev-probe";
import { useModel } from "~/lib/three/use-model";

import { checkScene, WATCHING } from "./overlap-watch";
import { type Light, sceneRung, setSceneRung, SKY } from "./scene-device";
import type { HostStore, SceneClaim } from "./scene-host";
import { OvercastContext, SunContext } from "./scene-light";
import { SKY_FILES } from "./world-assets.gen";

/**
 * Forgets every file that failed, so asking again really fetches it
 * (R3F's cache keeps a failure for good). Says which, the first for the
 * report.
 */
export function forgetFailedFiles(error: unknown): string[] {
  const files = takeFailedFiles();
  for (const [url, kind] of files) {
    if (kind === "model") useModel.clear(url);
    else useSturdyTexture.clear(url);
  }
  const urls = files.map(([url]) => url);
  // R3F names the file in its message: "Could not load <url>: …". A sky
  // (drei's own loader) or a picture outside the sturdy loaders.
  const named = /Could not load (\S+?):?(?:\s|$)/.exec(
    error instanceof Error ? error.message : String(error),
  )?.[1];
  if (named && !urls.includes(named)) {
    if (/\.(?:hdr|exr)(?:\?|$)/.test(named)) {
      useEnvironment.clear({ files: named });
    } else if (/\.(?:glb|gltf)(?:\?|$)/.test(named)) {
      useModel.clear(named);
    } else {
      useSturdyTexture.clear(named);
    }
    urls.push(named);
  }
  return urls;
}

/**
 * The canvas itself, inside the holder that moves from slot to slot.
 * Remade only when the phone takes the surface back.
 */
export default function SharedCanvas({
  store,
  tier,
}: {
  store: HostStore;
  tier: BoardTier;
}) {
  React.useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  const claim = store.claim;
  const [rung, setRung] = React.useState(() => sceneRung(tier));
  const [surface, setSurface] = React.useState(0);
  const step = sceneRungAt(tier, rung);
  const playing = claim?.playing ?? false;
  const light = claim?.light ?? "day";
  const ownLight = claim?.ownLight ?? false;
  const sky = SKY[light];

  // Too slow while it plays (drei's `PerformanceMonitor`): one step down
  // the ladder, the shadows first and the sharpness last; fast for long
  // enough, one step back up. Kept for the scenes after it and next visit.
  const settle = React.useCallback(
    (next: number) => {
      if (next === rung) return;
      setSceneRung(tier, next);
      setRung(next);
    },
    [tier, rung],
  );
  const slow = React.useCallback(
    () => settle(sceneStepDown(tier, rung)),
    [settle, tier, rung],
  );
  const fast = React.useCallback(
    () => settle(sceneStepUp(tier, rung)),
    [settle, tier, rung],
  );

  // Whether this surface has shown a scene yet: the first pays for the
  // sky and the shared shaders, the rest reuse them.
  const shownOnce = React.useRef(false);
  const ready = React.useCallback(() => {
    const first = !shownOnce.current;
    shownOnce.current = true;
    store.claim?.onReady(first);
  }, [store]);
  const failed = React.useCallback(
    (error: unknown) => store.claim?.onError(error, false),
    [store],
  );
  // The phone took the surface back (too many at once, or the GPU reset):
  // a new one for the next try, and the block asks again.
  const lost = React.useCallback(() => {
    shownOnce.current = false;
    setSurface((n) => n + 1);
    store.claim?.onError(new Error("The drawing surface was lost"), true);
  }, [store]);

  // How smoothly it drew while it played, said once it stops.
  const meter = React.useRef<{ fps: number[]; rung: number } | null>(null);
  const reportFrames = React.useCallback(() => {
    const m = meter.current;
    meter.current = null;
    if (!m || m.fps.length < 3) return;
    const { p50, p10 } = fpsSummary(m.fps);
    analytics.framesMeasured({
      surface: "scene",
      tier,
      fps_p50: p50,
      fps_p10: p10,
      rung_start: m.rung,
      rung_end: rung,
      seconds: m.fps.length,
    });
  }, [tier, rung]);
  React.useEffect(() => {
    if (!playing) return;
    meter.current = { fps: [], rung };
    return reportFrames;
    // The meter runs for one play, whatever the rung does meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, claim?.key]);

  return (
    <Canvas
      key={surface}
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
      style={{
        position: "absolute",
        inset: 0,
        opacity: claim?.shown ? 1 : 0,
        transition: "opacity 320ms ease-out",
      }}
      aria-hidden
    >
      <DevProbe name="scene" />
      <LostSurface onLost={lost} />
      <Exposure value={sky.exposure} />
      {/* Measured only while it plays: a still scene draws on demand, and
          its few frames would read as a slow phone. */}
      {playing ? (
        <>
          <PerformanceMonitor
            bounds={SCENE_BOUNDS}
            onDecline={slow}
            onIncline={fast}
            flipflops={3}
          />
          <FrameMeter meter={meter} />
        </>
      ) : null}
      {ownLight ? (
        // The scene lights itself (the cabin's yard photo and its sun).
        <SceneBody claim={claim} sky={null} onReady={ready} onError={failed} />
      ) : (
        <Lights light={light} shadow={step.shadow} sky={step.sky}>
          <SceneBody
            claim={claim}
            sky={step.sky ? <SkyLight light={light} /> : null}
            onReady={ready}
            onError={failed}
          />
        </Lights>
      )}
    </Canvas>
  );
}

/** The claiming block's scene, its sky, and the ready signal. */
function SceneBody({
  claim,
  sky,
  onReady,
  onError,
}: {
  claim: SceneClaim | null;
  sky: React.ReactNode;
  onReady: () => void;
  onError: (error: unknown) => void;
}) {
  if (!claim) return null;
  return (
    <SceneBoundary key={claim.key} onError={onError}>
      <React.Suspense fallback={null}>
        {sky}
        {claim.scene}
        <Ready onReady={onReady} />
        {WATCHING ? <OverlapWatch label={claim.label} /> : null}
      </React.Suspense>
    </SceneBoundary>
  );
}

/**
 * A scene is watched, not driven: under 45 frames a second it steps down,
 * over 55 (a 60 Hz phone with room to spare) it steps back up.
 */
const SCENE_BOUNDS = (): [number, number] => [45, 55];

/** Frames drawn each second while a scene plays, for `frames_measured`. */
function FrameMeter({
  meter,
}: {
  meter: React.RefObject<{ fps: number[]; rung: number } | null>;
}) {
  const count = React.useRef({ frames: 0, since: 0 });
  useFrame(() => {
    const now = performance.now();
    const c = count.current;
    if (c.since === 0) c.since = now;
    c.frames++;
    if (now - c.since >= 1000) {
      // A hidden tab draws nothing; a gap that long is not a slow phone.
      if (now - c.since < 2000) {
        meter.current?.fps.push((c.frames * 1000) / (now - c.since));
      }
      c.frames = 0;
      c.since = now;
    }
  });
  return null;
}

/** A failed file or chunk ends this scene, not the lesson. */
class SceneBoundary extends React.Component<
  { onError: (error: unknown) => void; children: React.ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The light's exposure, set on the one renderer as scenes come and go. */
function Exposure({ value }: { value: number }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  React.useLayoutEffect(() => {
    gl.toneMappingExposure = value;
    invalidate();
  }, [gl, value, invalidate]);
  return null;
}

/**
 * Mounted with the scene's contents inside one Suspense: it runs once
 * everything has loaded. Compiles every shader the scene needs (no hitch
 * on the first frame; programs the lesson already has are reused), draws
 * once, waits two frames, then says ready.
 */
function Ready({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  React.useEffect(() => {
    let gone = false;
    const done = () => {
      if (!gone) onReady();
    };
    void compileReady(gl, scene, camera)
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

/**
 * three's `compileAsync`, minus its one trap: a material swapped out and
 * disposed between the compile and the check (the cabin's lamps and
 * livery dress the car in copies) has no program left, and three's own
 * check throws on it, out of reach of any catch, so the scene never says
 * ready. Here a material with no program is simply not waited for.
 */
function compileReady(
  gl: THREE.WebGLRenderer,
  scene: THREE.Object3D,
  camera: THREE.Camera,
): Promise<void> {
  const materials = gl.compile(scene, camera);
  const parallel = gl.extensions.has("KHR_parallel_shader_compile");
  return new Promise((resolve) => {
    const check = () => {
      for (const material of materials) {
        const program = (
          gl.properties.get(material) as {
            currentProgram?: { isReady: () => boolean };
          }
        ).currentProgram;
        if (!program || program.isReady()) materials.delete(material);
      }
      if (materials.size === 0) resolve();
      else window.setTimeout(check, 10);
    };
    if (parallel) check();
    else window.setTimeout(check, 10);
  });
}

/** Says when the phone takes the canvas's drawing surface away. */
function LostSurface({ onLost }: { onLost: () => void }) {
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
  // A step on the ladder: a new shadow picture size, or none. The old one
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
