/**
 * The cabin's place in a lesson step, shared by `<CabinTour>` and
 * `<CabinFind>`: the scene in the lesson's one canvas (`WorldCanvas`, with
 * its loader, its retry and its still when 3D cannot be drawn), the
 * block's pins over it, kept on their parts as the camera moves, and
 * theory's "your turn" cue while it asks.
 *
 * `useCabinControls` is the car the block works: a pedal pressed and let
 * up, the handbrake let off and put back, the lever into first and out,
 * the indicator ticking, the wipers sweeping, a warning lamp lit.
 */
import "./cabin.css";

import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { playCabin } from "~/lib/lesson/cabin/cabin-sounds";
import {
  type Controls,
  type Pedal,
  startingControls,
} from "~/lib/lesson/cabin/controls";
import type {
  CabinPart,
  CabinShotName,
  CabinWork,
} from "~/lib/lesson/cabin/parts";

import { type SceneAsk, SceneCue } from "../world3d/scene-cue";
import { WorldCanvas } from "../world3d/world-canvas";
import { CabinWorld, type PinAt } from "./cabin-world";

/** A pin over the cabin: its part, what it shows, how it looks. */
export type CabinPin = {
  part: CabinPart;
  label: React.ReactNode;
  /** For `data-state` (`cabin.css`). */
  state: string;
  name: string;
  disabled?: boolean;
  onClick: () => void;
};

export function CabinStage({
  label,
  shot,
  controls,
  warnBrake,
  pins,
  taps,
  onTap,
  ask,
  sound,
  onReady,
  onFail,
  fallback,
  className,
}: {
  label: string;
  shot: CabinShotName;
  controls: Controls;
  warnBrake?: boolean;
  pins: readonly CabinPin[];
  /** The parts a tap on the car itself selects. */
  taps: readonly CabinPart[];
  onTap?: (part: CabinPart) => void;
  ask?: SceneAsk | null;
  sound: boolean;
  onReady?: () => void;
  onFail?: () => void;
  /** Shown when the cabin cannot be drawn. */
  fallback?: React.ReactNode;
  className?: string;
}) {
  const frame = React.useRef<HTMLDivElement>(null);
  const pinsAt = React.useRef(new Map<string, PinAt>());
  const pinned = React.useMemo(() => pins.map((p) => p.part), [pins]);
  // The same list while the same parts are pinned, so the scene keeps its
  // worked-out points.
  const pinKey = pinned.map((p) => p.id).join(" ");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stablePins = React.useMemo(() => pinned, [pinKey]);

  // The pins follow the car each frame: where the scene projected each.
  // Placed with `translate`, so a pin's own motion plays on top.
  React.useEffect(() => {
    let raf = 0;
    const place = () => {
      raf = requestAnimationFrame(place);
      const box = frame.current;
      if (!box) return;
      const w = box.clientWidth;
      const h = box.clientHeight;
      for (const el of box.querySelectorAll<HTMLElement>("[data-pin]")) {
        const at = pinsAt.current.get(el.dataset.pin ?? "");
        const inside =
          at &&
          at.front &&
          at.x >= 0.02 &&
          at.x <= 0.98 &&
          at.y >= 0.02 &&
          at.y <= 0.98;
        el.style.visibility = inside ? "visible" : "hidden";
        if (at) {
          el.style.translate = `${(at.x * w - 22).toFixed(1)}px ${(at.y * h - 22).toFixed(1)}px`;
        }
      }
    };
    raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, []);

  const [ready, setReady] = React.useState(false);
  const readied = React.useCallback(() => {
    setReady(true);
    onReady?.();
  }, [onReady]);

  return (
    <div
      ref={frame}
      data-waiting={ask ? "" : undefined}
      className={cn("cabin-frame scene-frame", className)}
    >
      <WorldCanvas
        label={label}
        ownLight
        live
        onReady={readied}
        onFail={onFail}
        fallback={fallback}
        className="cabin-scene"
      >
        {(tier) => (
          <CabinWorld
            tier={tier}
            shot={shot}
            controls={controls}
            warnBrake={warnBrake}
            pins={stablePins}
            pinsAt={pinsAt}
            taps={taps}
            onTap={onTap}
            sound={sound}
          />
        )}
      </WorldCanvas>
      {ready
        ? pins.map((pin) => (
            <button
              key={pin.part.id}
              type="button"
              data-pin={pin.part.id}
              data-state={pin.state}
              className="cabin-pin"
              style={{ visibility: "hidden" }}
              disabled={pin.disabled}
              aria-label={pin.name}
              onClick={pin.onClick}
            >
              <span>{pin.label}</span>
            </button>
          ))
        : null}
      {ask && ready ? <SceneCue ask={ask} /> : null}
    </div>
  );
}

const PEDALS: Record<string, Pedal> = {
  clutch: "clutch",
  brake: "brake",
  accelerator: "accelerator",
};

/**
 * The car a cabin block works: parked (handbrake on, in neutral, a manual
 * car), and each part worked as a driver works it, then put back.
 */
export function useCabinControls(
  sound: boolean,
  /** Which way the indicator ticks when it is worked. */
  signal: "left" | "right" = "right",
  /** The gear lever goes into first and stays there (parking on a slope). */
  stayInFirst = false,
) {
  const [controls, setControls] = React.useState<Controls>(() =>
    startingControls("manual"),
  );
  const [warnBrake, setWarnBrake] = React.useState(false);
  const timers = React.useRef<number[]>([]);
  const clear = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };
  React.useEffect(() => clear, []);

  const play = React.useCallback(
    (s: Parameters<typeof playCabin>[0], volume?: number) => {
      if (sound) playCabin(s, volume);
    },
    [sound],
  );

  const work = React.useCallback(
    (part: CabinPart) => {
      clear();
      const later = (ms: number, f: () => void) => {
        timers.current.push(window.setTimeout(f, ms));
      };
      const set = (change: (c: Controls) => Partial<Controls>) =>
        setControls((c) => ({ ...c, ...change(c) }));
      // Back to parked first: one part works at a time.
      setControls(startingControls("manual"));
      setWarnBrake(part.works === "warn-brake");
      const kind: CabinWork | undefined = part.works;
      switch (kind) {
        case "press": {
          const pedal = PEDALS[part.id];
          if (!pedal) return;
          set((c) => ({ pedals: { ...c.pedals, [pedal]: true } }));
          if (pedal === "clutch") play("clutch", 0.6);
          later(1300, () =>
            set((c) => ({ pedals: { ...c.pedals, [pedal]: false } })),
          );
          return;
        }
        case "handbrake":
          set(() => ({ handbrake: false }));
          play("release");
          later(1500, () => {
            set(() => ({ handbrake: true }));
            play("ratchet");
          });
          return;
        case "shift":
          set((c) => ({ pedals: { ...c.pedals, clutch: true } }));
          later(350, () => {
            set(() => ({ gear: "1" }));
            play("clunk");
          });
          if (!stayInFirst) {
            later(1500, () => {
              set(() => ({ gear: "N" }));
              play("clunk");
            });
          }
          later(1900, () =>
            set((c) => ({ pedals: { ...c.pedals, clutch: false } })),
          );
          return;
        case "indicate":
          set(() => ({ indicator: signal }));
          play("click");
          later(3400, () => {
            set(() => ({ indicator: null }));
            play("click");
          });
          return;
        case "hoot":
          set(() => ({ horn: true }));
          play("horn");
          later(700, () => set(() => ({ horn: false })));
          return;
        case "beam":
          set(() => ({ lights: "dipped" }));
          play("click");
          later(1400, () => {
            set(() => ({ fullBeam: true }));
            play("click");
          });
          later(3000, () => {
            set(() => ({ fullBeam: false }));
            play("click");
          });
          return;
        case "wipe":
          set(() => ({ wipers: "slow" }));
          play("click");
          later(3000, () => {
            set(() => ({ wipers: "off" }));
            play("click");
          });
          return;
        default:
          return;
      }
    },
    [play, signal, stayInFirst],
  );

  return { controls, warnBrake, work };
}
