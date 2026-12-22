/**
 * Driving in a class (docs/live/realtime-protocol.md, Motion): the driver's
 * own screen moves the car through the board's physics (`class-physics.ts`:
 * solid kerbs and pieces, shoved cars and cones), sends its pose and what
 * it shoved 20 times a second and runs the referee (`freeRefStep`, with the
 * class's rules), calling each fault to the class. Everyone else only draws
 * the poses. Steered by the on-screen stick or the arrow keys (or WASD).
 */
import { CAR, type CarState } from "@workspace/board-core/car";
import type { Contact } from "@workspace/board-core/contact";
import { carStep, keysStick, stickInput } from "@workspace/board-core/drive";
import { faultName } from "@workspace/board-core/fault-names";
import { createFree, freeRefStep } from "@workspace/board-core/free-referee";
import { createRef } from "@workspace/board-core/referee";
import {
  atFinish,
  FINISH_LINE,
  passingObstruction,
} from "@workspace/live-protocol/footprint";
import { MAX_PUSHED } from "@workspace/live-protocol/room";
import { useEffect, useRef } from "react";

import { toast } from "~/lib/class/notify";

import {
  type ClassDrive,
  endDrive,
  loadClassPhysics,
  moved,
  placeCar,
  shovedPoses,
  startDrive,
  STEP,
  stepDrive,
  syncPieces,
} from "./class-physics";
import { contactFault, touching } from "./contact";
import { defaultStart } from "./mock-class";
import { useClassStore } from "./store";

export type Stick = { x: number; y: number };

const SEND_EVERY = 50;
/** How far back a "put it back" goes, in frames (60 a second). */
const BACK_FRAMES = 60;
/** At most this many physics steps a frame (a slow phone catches up, a little). */
const MAX_STEPS = 4;
/** One contact with the same piece is called once in this long. */
const CONTACT_COOLDOWN = 3000;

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
    let frame = 0;
    let drive: ClassDrive | null = null;
    let alive = true;

    const run = (physical: boolean) => {
      const s = store.getState();
      const start =
        s.localCar ?? s.room.car ?? s.room.board.start ?? defaultStart();
      let car: CarState = { ...start, speed: 0, steer: 0 };
      if (physical) drive = startDrive(car, s.room.board.pieces);
      const ref = createRef();
      const free = createFree();
      const history: CarState[] = [];
      let last = performance.now();
      let sentAt = 0;
      /** Time not yet stepped: the physics runs in fixed steps. */
      let owed = 0;
      /** At the finish already: said once, again only after driving off. */
      let arrived = false;
      /** When each piece was last hit, so a car resting on it is called once. */
      const hitAt = new Map<string, number>();

      const call = (
        kind: string,
        serious: boolean,
        words?: boolean,
        at: { x: number; z: number } = car,
      ) => {
        const state = store.getState();
        state.send({ type: "fault", kind, serious, x: at.x, z: at.z });
        if (words) toast.error(faultName(kind), { id: "contact" });
      };

      /** A piece the car touched: called once in a while, if the rules ask. */
      const hit = (id: string, now: number) => {
        const state = store.getState();
        const piece = state.room.board.pieces.find((p) => p.id === id);
        if (
          !piece ||
          !state.room.board.world.referee ||
          !state.room.rules.collisions ||
          now - (hitAt.get(id) ?? -Infinity) < CONTACT_COOLDOWN
        ) {
          return;
        }
        hitAt.set(id, now);
        // Called where the two met, between the car and what it hit.
        call(contactFault(piece.kind), true, true, {
          x: (car.x + piece.pose.x) / 2,
          z: (car.z + piece.pose.z) / 2,
        });
      };

      /** The referee for one step of `dt` seconds. */
      const judge = (contacts: readonly Contact[], dt: number) => {
        const state = store.getState();
        if (!state.room.board.world.referee) return;
        const result = freeRefStep(
          ref,
          free,
          car,
          contacts,
          dt,
          { length: CAR.length, width: CAR.width },
          state.room.rules,
          // Round an upside-down car or other block in its lane, the
          // other side's lane and a continuous line are the way past it.
          passingObstruction(car, state.room.board.pieces),
        );
        // The small calls (a kerb, a stop where one should not stop):
        // shown on the board, not said.
        for (const small of result.small) call(small.id, false);
        if (result.fault) {
          // The board shows every call where it happened; a serious one
          // is also said to the driver.
          call(result.fault.id, result.fault.serious, result.fault.serious);
        }
        const to = result.place
          ? { ...result.place, speed: 0, steer: 0 }
          : result.back && history.length
            ? { ...history[0]!, speed: 0, steer: 0 }
            : null;
        if (to) {
          car = to;
          history.length = 0;
          if (drive) placeCar(drive, car);
        }
      };

      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const state = store.getState();
        const paused = state.room.board.world.paused;
        const scale = state.room.board.world.timeScale;
        const k = keysStick(keys.current);
        const input = stickInput(
          k.x || stick.current.x,
          k.y || stick.current.y,
        );
        if (!paused && dt > 0) {
          if (drive) {
            syncPieces(drive, state.room.board.pieces, now);
            owed = Math.min(owed + dt * scale, STEP * MAX_STEPS);
            while (owed >= STEP) {
              owed -= STEP;
              const step = stepDrive(drive, car, input, now);
              for (const id of step.hits) hit(id, now);
              history.push({ ...car });
              if (history.length > BACK_FRAMES) history.shift();
              judge(step.contacts, STEP);
            }
            state.setShoved(shovedPoses(drive, now));
          } else {
            // No physics (Rapier did not load): the car rolls and stops at
            // a piece, as a flat board's would.
            const before = car;
            car = carStep(car, input, dt * scale);
            const size = { length: CAR.length, width: CAR.width };
            const pieces = state.room.board.pieces;
            const piece = touching({ ...car, ...size }, pieces);
            const was = piece ? touching({ ...before, ...size }, pieces) : null;
            if (piece && piece.id !== was?.id) {
              car = { ...before, speed: 0 };
              hit(piece.id, now);
            }
            history.push(car);
            if (history.length > BACK_FRAMES) history.shift();
            judge([], dt * scale);
          }
        }
        const pose = { x: car.x, z: car.z, heading: car.heading };
        state.setLocalCar(pose);
        if (now - sentAt >= SEND_EVERY) {
          sentAt = now;
          const pushed = drive ? moved(drive) : [];
          state.send({
            type: "pose",
            epoch: state.room.control.epoch,
            pose,
            ...(pushed.length ? { pushed: pushed.slice(0, MAX_PUSHED) } : {}),
          });
          // After the pose, so the class sees the car there too.
          const finish = state.room.board.finish;
          const there = finish !== null && atFinish(pose, finish);
          if (there && !arrived) state.send({ type: "finish.reached" });
          if (there) arrived = true;
          else if (
            !finish ||
            Math.hypot(pose.x - finish.x, pose.z - finish.z) > FINISH_LINE.width
          ) {
            arrived = false;
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    loadClassPhysics().then(
      () => alive && run(true),
      () => {
        if (!alive) return;
        toast("The board's physics did not load: driving without it.");
        run(false);
      },
    );
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      endDrive(drive);
      store.getState().setShoved(null);
    };
  }, [store, stick]);
}
