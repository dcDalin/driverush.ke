/**
 * The 3D stick: a thumb landing in the band gets a stick under it, the push
 * is written straight into the drive's `stick` (clamped to the rim, the
 * dead zone kept), up the screen is away from you whichever seat, and
 * letting go stops the car.
 */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createAssist,
  STICK_DEADZONE,
  stickToInput,
} from "~/lib/board/joystick";
import { drive, resetInput, stick } from "~/lib/board/runtime";
import { resetStickHud, touch, useStickHud } from "~/lib/board/stick-hud";

import {
  type Renderer,
  renderScene,
  type TestInstance,
} from "../../../../test/support/r3f";
import {
  pushFromDrag,
  STICK_REACH,
  stickFromDrag,
  StickPad,
} from "./drive-stick";

function band(r: Renderer): TestInstance {
  const found = r.scene.findAll(
    (node) =>
      node.type === "Mesh" && typeof node.props.onPointerDown === "function",
  )[0];
  if (!found) throw new Error("no band");
  return found;
}
const pointer = (
  x: number,
  y: number,
  extra: Record<string, unknown> = {},
) => ({
  pointerId: 1,
  pointerType: "touch",
  buttons: 1,
  button: 0,
  clientX: x,
  clientY: y,
  timeStamp: performance.now(),
  point: new THREE.Vector3(x, y, 0),
  ...extra,
});

afterEach(() => {
  resetInput();
  resetStickHud();
});

describe("the stick's push", () => {
  it("is a share of the rim, clamped to it, with up the screen negative", () => {
    expect(stickFromDrag(STICK_REACH, 0)).toEqual({ x: 1, y: -0 });
    // Up the Hud is up the screen: the stick counts down as positive.
    expect(stickFromDrag(0, STICK_REACH / 2)).toEqual({ x: 0, y: -0.5 });
    const far = stickFromDrag(300, 400);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    // A thumb that has barely moved is inside the dead zone.
    const tiny = stickFromDrag(STICK_REACH * 0.05, 0);
    expect(Math.hypot(tiny.x, tiny.y)).toBeLessThan(STICK_DEADZONE);
  });

  it("drives away from the seat whichever side of the table you stand at", () => {
    const up = stickFromDrag(0, STICK_REACH);
    const input = { steer: 0, throttle: 0, brake: 0 };
    for (const [seat, heading] of [
      ["south", 0],
      ["north", Math.PI],
      ["west", Math.PI / 2],
      ["east", -Math.PI / 2],
    ] as const) {
      const car = { x: 0, z: 50, heading, speed: 0, steer: 0 };
      stickToInput(up, car, input, { seat, assist: false }, createAssist());
      // Pushed up the screen with the car facing away: straight on, throttle.
      expect(input.throttle).toBeGreaterThan(0.5);
      expect(Math.abs(input.steer)).toBeLessThan(0.05);
    }
  });
});

describe("<StickPad>", () => {
  it("floats under a thumb, writes the push into the drive, and lets go", async () => {
    useStickHud.setState({ active: true, nudge: false });
    drive.seat = "south";
    const grabbed = vi.fn();
    const r = await renderScene(<StickPad simple calm onGrab={grabbed} />);
    await r.fireEvent(band(r), "pointerDown", pointer(0, -300));
    expect(grabbed).toHaveBeenLastCalledWith(true);
    expect(touch.dragging).toBe(true);
    expect(useStickHud.getState().held).toBe(true);

    // The knob, dragged up the screen by half the rim. (In Node drei's
    // DragControls hears no pointer moves: use-gesture falls back to the
    // window's mouse events, so the move is handed to its `onDrag` here.)
    for (let up = 0; up <= STICK_REACH / 2; up += 6) {
      pushFromDrag(new THREE.Matrix4().makeTranslation(0, up, 0));
    }
    expect(stick.y).toBeLessThan(-STICK_DEADZONE);
    expect(Math.abs(stick.x)).toBeLessThan(0.05);
    expect(useStickHud.getState().pushed).toBe("touch");

    await r.fireEvent(band(r), "pointerUp", pointer(640, 560));
    expect(touch.dragging).toBe(false);
    expect(stick).toEqual({ x: 0, y: 0 });
    expect(grabbed).toHaveBeenLastCalledWith(false);
  });
});
