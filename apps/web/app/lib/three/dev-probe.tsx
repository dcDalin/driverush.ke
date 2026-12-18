/**
 * Development only: lets the budget sweep (`npm run scenes:budget`) read what
 * a canvas costs: draw calls, triangles, textures and geometries in GPU
 * memory, and frames drawn per second. Put `<DevProbe name="..." />` in a
 * canvas; it reads `gl.info` after each frame and does nothing in a
 * production build.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";

export type CanvasCost = {
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  /** Frames drawn in the last second. */
  fps: number;
};

const costs = () => {
  const w = window as Window & { __canvasCost?: Record<string, CanvasCost> };
  w.__canvasCost ??= {};
  return w.__canvasCost;
};

function Probe({ name, allPasses }: { name: string; allPasses: boolean }) {
  const gl = useThree((s) => s.gl);
  const frames = React.useRef<number[]>([]);
  /** Every pass drawn since the last frame's reading (`allPasses`). */
  const drawn = React.useRef({ calls: 0, triangles: 0 });
  React.useEffect(() => {
    // Draw-call counts are per frame. three resets them at the start of each
    // `render` (after the shadow map is drawn, so the shadows are never in
    // them). The sweep reads the last pass; or (`allPasses`, a canvas that
    // draws more than once a frame: a Hud over it, a mirror) every pass's,
    // added up through the frame, still without the shadows.
    gl.info.autoReset = true;
    if (!allPasses) {
      return () => {
        delete costs()[name];
      };
    }
    const render = gl.render;
    gl.render = (scene, camera) => {
      render.call(gl, scene, camera);
      drawn.current.calls += gl.info.render.calls;
      drawn.current.triangles += gl.info.render.triangles;
    };
    return () => {
      gl.render = render;
      delete costs()[name];
    };
  }, [gl, name, allPasses]);
  // At the start of each frame, for the frame before (a priority above 0
  // would take over drawing).
  useFrame(() => {
    const now = performance.now();
    const times = frames.current;
    times.push(now);
    while (times.length && (times[0] ?? now) < now - 1000) times.shift();
    const { render, memory } = gl.info;
    const passes = drawn.current;
    costs()[name] = {
      calls: allPasses ? passes.calls : render.calls,
      triangles: allPasses ? passes.triangles : render.triangles,
      textures: memory.textures,
      geometries: memory.geometries,
      fps: times.length,
    };
    passes.calls = 0;
    passes.triangles = 0;
  }, -1000);
  return null;
}

export function DevProbe({
  name,
  allPasses = false,
}: {
  name: string;
  /** Count every pass a frame draws, not just the last. */
  allPasses?: boolean;
}) {
  return import.meta.env.DEV ? (
    <Probe name={name} allPasses={allPasses} />
  ) : null;
}
