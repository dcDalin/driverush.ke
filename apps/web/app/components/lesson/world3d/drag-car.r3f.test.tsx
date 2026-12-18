/**
 * Dragging your car to where you would put it (`<Hotspot drag>`: which
 * lane, where to wait at a crossing, where to stop), with drei's
 * `DragControls`: pointer down on the car, across the ground, up; it is
 * let go at a spot, and the place it is in is the answer.
 */
import { describe, expect, it, vi } from "vitest";

import { renderScene } from "../../../../test/support/r3f";
import { middleOf, placeAt } from "./places";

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
const { DragCar } = await import("./drag-car");
// Loaded: no page to draw on for the test renderer (it makes its own
// canvas), but a window still for use-gesture, which looks there as it drags.
vi.stubGlobal("document", { pointerLockElement: null });
vi.stubGlobal("HTMLElement", class {});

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

describe("where a car stands", () => {
  const lanes = [
    { x: 0, y: 0, w: 100, h: 40 },
    { x: 0, y: 40, w: 100, h: 20 },
    { x: 0, y: 60, w: 100, h: 40 },
  ];

  it("is in the place whose box holds it", () => {
    expect(placeAt(lanes, { x: 50, y: 10 })).toBe(0);
    expect(placeAt(lanes, { x: 50, y: 50 })).toBe(1);
    expect(placeAt(lanes, { x: 50, y: 90 })).toBe(2);
  });

  it("is in the nearest place within the slack, and in none past it", () => {
    expect(placeAt(lanes, { x: 105, y: 90 }, 10)).toBe(2);
    expect(placeAt(lanes, { x: 150, y: 90 }, 10)).toBe(-1);
    expect(placeAt([undefined, lanes[0]], { x: 50, y: 10 })).toBe(1);
  });

  it("stands in the middle of a place", () => {
    expect(middleOf({ x: 10, y: 20, w: 40, h: 10 })).toEqual({ x: 30, y: 25 });
  });
});

describe("your car dragged in the picture", () => {
  it("follows the finger across the ground, and is let go where it was dropped", async () => {
    const onMove = vi.fn();
    const onDrop = vi.fn();
    const metre = 10;
    const r = await renderScene(
      <DragCar
        metre={metre}
        at={{ x: 0, y: 0 }}
        heading={0}
        bounds={{ x0: -400, x1: 400, y0: -400, y1: 400 }}
        onMove={onMove}
        onDrop={onDrop}
      />,
      // Looking down at the ground from in front, as a scene's camera does.
      { camera: { position: [0, 30, 20], fov: 40 } },
    );
    const handle = r.scene.findAll(
      (n) => typeof n.props.onPointerDown === "function",
    )[0]!;
    expect(handle).toBeDefined();
    await r.fireEvent(handle, "onPointerDown", pointer(640, 400, [0, 0.8, 0]));
    // Across the picture to the right: along the road (+x).
    for (const x of [680, 760, 860, 960]) {
      await r.fireEvent(handle, "onPointerMove", pointer(x, 400, [0, 0, 0]));
    }
    await r.fireEvent(handle, "onPointerUp", pointer(960, 400, [0, 0, 0]));
    expect(onMove).toHaveBeenCalled();
    expect(onDrop).toHaveBeenCalledTimes(1);
    const [at] = vi.mocked(onDrop).mock.calls[0]!;
    // To the right, on the ground (y on the flat is the world's z).
    expect(at.x).toBeGreaterThan(5);
    expect(Math.abs(at.y)).toBeLessThan(Math.abs(at.x));
    // Dropped there, it is in the place on the right, not the one it left.
    const left = { x: -100, y: -50, w: 100, h: 100 };
    const right = { x: 0, y: -50, w: 400, h: 100 };
    expect(placeAt([left, right], at)).toBe(1);
  });

  it("never goes past the scene's edge", async () => {
    const onDrop = vi.fn();
    const r = await renderScene(
      <DragCar
        metre={10}
        at={{ x: 0, y: 0 }}
        heading={0}
        bounds={{ x0: -400, x1: 20, y0: -400, y1: 400 }}
        onMove={() => {}}
        onDrop={onDrop}
      />,
      { camera: { position: [0, 30, 20], fov: 40 } },
    );
    const handle = r.scene.findAll(
      (n) => typeof n.props.onPointerDown === "function",
    )[0]!;
    await r.fireEvent(handle, "onPointerDown", pointer(640, 400, [0, 0.8, 0]));
    for (const x of [800, 1000, 1200]) {
      await r.fireEvent(handle, "onPointerMove", pointer(x, 400, [0, 0, 0]));
    }
    await r.fireEvent(handle, "onPointerUp", pointer(1200, 400, [0, 0, 0]));
    const [at] = vi.mocked(onDrop).mock.calls[0]!;
    expect(at.x).toBeLessThanOrEqual(20 + 1e-6);
  });
});
