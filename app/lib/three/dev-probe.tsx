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

function Probe({ name }: { name: string }) {
  const gl = useThree((s) => s.gl);
  const frames = React.useRef<number[]>([]);
  React.useEffect(() => {
    // Draw-call counts are per frame: the sweep reads the last one.
    gl.info.autoReset = true;
    return () => {
      delete costs()[name];
    };
  }, [gl, name]);
  // After the scene is drawn (a priority above 0 would take over drawing).
  useFrame(() => {
    const now = performance.now();
    const times = frames.current;
    times.push(now);
    while (times.length && (times[0] ?? now) < now - 1000) times.shift();
    const { render, memory } = gl.info;
    costs()[name] = {
      calls: render.calls,
      triangles: render.triangles,
      textures: memory.textures,
      geometries: memory.geometries,
      fps: times.length,
    };
  }, -1000);
  return null;
}

export function DevProbe({ name }: { name: string }) {
  return import.meta.env.DEV ? <Probe name={name} /> : null;
}
