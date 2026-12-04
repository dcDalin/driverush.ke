/**
 * Dragging a warning triangle along the road in 3D (drei's
 * `DragControls`): pointer down on it, along, up; it is let go at a
 * distance on the sliders' steps, where it stays until Check.
 */
import { describe, expect, it, vi } from "vitest";

import { renderScene } from "../../../../test/support/r3f";
import type { Drag } from "./triangle-lab";

// drei's DragControls drags with use-gesture, which looks for a browser's
// pointer events when it loads: a page's bare minimum, before it does.
const page = {
  createElement: () => ({
    style: {},
    setAttribute: () => {},
    getContext: () => null,
  }),
  addEventListener: () => {},
  removeEventListener: () => {},
  documentElement: { style: {} },
  body: { style: {} },
};
vi.stubGlobal("document", page);
vi.stubGlobal("window", {
  document: page,
  navigator: { maxTouchPoints: 0 },
  onpointerdown: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
});
const { DraggableTriangle, metresAt, triangleAt } =
  await import("./triangle-lab");
// Loaded: no page to draw on for the test renderer (it makes its own
// canvas), but a window still for use-gesture, which looks there as it drags.
vi.stubGlobal("document", { pointerLockElement: null });
vi.stubGlobal("HTMLElement", class {});

const U = 1.6;

/** A small box where the triangle stands, to put a finger on. */
function Marker({ x, z }: { x: number; z: number }) {
  return (
    <mesh name="triangle" position={[x, 0.5, z]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial />
    </mesh>
  );
}

/** A pointer event the way R3F hands one on (a point where the ray met it). */
function pointer(
  x: number,
  y: number,
  point: [number, number, number],
): Record<string, unknown> {
  const target = {
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    hasPointerCapture: () => true,
  };
  return {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    buttons: 1,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    isPrimary: true,
    target,
    currentTarget: target,
    point: { x: point[0], y: point[1], z: point[2] },
    nativeEvent: { pointerId: 1 },
    preventDefault: () => {},
    stopPropagation: () => {},
    persist: () => {},
  };
}

describe("the distances, read off the road", () => {
  it("takes a spot back round the bend to its metres, on the sliders' steps", () => {
    for (const m of [0, 15, 35, 50, 70, 100]) {
      expect(metresAt("behind", triangleAt("behind", m).x)).toBe(m);
      expect(metresAt("ahead", triangleAt("ahead", m).x)).toBe(m);
    }
    // Between steps, the nearest step.
    expect(metresAt("behind", triangleAt("behind", 52).x)).toBe(50);
  });
});

describe("a warning triangle dragged in the picture", () => {
  it("moves back along the road as it is dragged, and reports where it is let go", async () => {
    const drag: Drag = { move: vi.fn(), drop: vi.fn() };
    const at = triangleAt("behind", 15);
    const r = await renderScene(
      <DraggableTriangle side="behind" metres={15} drag={drag}>
        <Marker x={at.x / U} z={at.y / U} />
      </DraggableTriangle>,
    );
    const handle = r.scene.findAll(
      (n) => typeof n.props.onPointerDown === "function",
    )[0]!;
    expect(handle).toBeDefined();
    await r.fireEvent(
      handle,
      "onPointerDown",
      pointer(400, 300, [at.x / U, 0.5, at.y / U]),
    );
    // Dragged toward the left of the picture: back from your car.
    for (const x of [380, 340, 300, 250]) {
      await r.fireEvent(handle, "onPointerMove", pointer(x, 300, [0, 0, 0]));
    }
    await r.fireEvent(handle, "onPointerUp", pointer(250, 300, [0, 0, 0]));
    expect(drag.drop).toHaveBeenCalledTimes(1);
    const [side, metres] = vi.mocked(drag.drop).mock.calls[0]!;
    expect(side).toBe("behind");
    // Further back than it started, on the sliders' steps, within them.
    expect(metres).toBeGreaterThan(15);
    expect(metres).toBeLessThanOrEqual(100);
    expect(metres % 5).toBe(0);
    // It moved as it was dragged, a step at a time.
    expect(vi.mocked(drag.move).mock.calls.length).toBeGreaterThan(0);
    expect(vi.mocked(drag.move).mock.calls.at(-1)![1]).toBe(metres);
  });
});
