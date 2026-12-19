/**
 * Driving in a class (docs/live/realtime-protocol.md, Motion): the driver's
 * own screen moves the car (`carStep`, the board's car on the flat), sends
 * its pose 20 times a second and runs the referee (`freeRefStep`, with the
 * class's rules), calling each fault to the class. Everyone else only draws
 * the poses. Steered by the on-screen stick or the arrow keys (or WASD).
 */
import { CAR, type CarState } from "@workspace/board-core/car";
import { carStep, keysStick, stickInput } from "@workspace/board-core/drive";
import { faultName } from "@workspace/board-core/fault-names";
import { createFree, freeRefStep } from "@workspace/board-core/free-referee";
import { createRef } from "@workspace/board-core/referee";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { defaultStart } from "./mock-class";
import { useClassStore } from "./store";

export type Stick = { x: number; y: number };

const SEND_EVERY = 50;
/** How far back a "put it back" goes, in frames (60 a second). */
const BACK_FRAMES = 60;

const KEYS: Record<string, "up" | "down" | "left" | "right"> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT")
  );
}

/**
 * Runs while mounted: mount it only while this person drives. `stick` is
 * the on-screen stick's position, read every frame.
 */
export function useDriveLoop(stick: { current: Stick }) {
  const store = useClassStore();
  const keys = useRef({ up: false, down: false, left: false, right: false });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!key || typing(e.target)) return;
      keys.current[key] = true;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const key = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (key) keys.current[key] = false;
    };
    const blur = () => {
      keys.current = { up: false, down: false, left: false, right: false };
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  useEffect(() => {
    const s = store.getState();
    const start =
      s.localCar ?? s.room.car ?? s.room.board.start ?? defaultStart();
    let car: CarState = { ...start, speed: 0, steer: 0 };
    const ref = createRef();
    const free = createFree();
    const history: CarState[] = [];
    let last = performance.now();
    let sentAt = 0;
    let frame = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const state = store.getState();
      const paused = state.room.board.world.paused;
      const scale = state.room.board.world.timeScale;
      if (!paused && dt > 0) {
        const k = keysStick(keys.current);
        const x = k.x || stick.current.x;
        const y = k.y || stick.current.y;
        car = carStep(car, stickInput(x, y), dt * scale);
        history.push(car);
        if (history.length > BACK_FRAMES) history.shift();

        if (state.room.board.world.referee) {
          const result = freeRefStep(
            ref,
            free,
            car,
            [],
            dt * scale,
            { length: CAR.length, width: CAR.width },
            state.room.rules,
          );
          if (result.fault) {
            const words = faultName(result.fault.id);
            state.send({
              type: "fault",
              kind: result.fault.id,
              serious: result.fault.serious,
              x: car.x,
              z: car.z,
            });
            // The board shows every call where it happened; a serious one
            // is also said to the driver.
            if (result.fault.serious) toast.error(words);
          }
          if (result.place) {
            car = { ...result.place, speed: 0, steer: 0 };
            history.length = 0;
          } else if (result.back && history.length) {
            car = { ...history[0]!, speed: 0, steer: 0 };
            history.length = 0;
          }
        }
      }
      const pose = { x: car.x, z: car.z, heading: car.heading };
      state.setLocalCar(pose);
      if (now - sentAt >= SEND_EVERY) {
        sentAt = now;
        state.send({ type: "pose", epoch: state.room.control.epoch, pose });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [store, stick]);
}
