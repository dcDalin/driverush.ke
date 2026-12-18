/**
 * The cabin labs' panel (chapter 5): every control a learner can work,
 * as buttons beside the 3D car, for a thumb, a keyboard or a screen
 * reader. The same moves as tapping the parts in the cabin
 * (`~/lib/lesson/cabin/controls`). A pedal stays down until pressed
 * again; the flash and the horn last as long as the button is held.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import {
  AUTO_GEARS,
  type Controls,
  type Gear,
  LIGHT_SWITCH,
  MANUAL_GEARS,
  type Move,
  type Pedal,
  type Wipers,
} from "~/lib/lesson/cabin/controls";

const LIGHT_NAMES = {
  off: "Off",
  parking: "Side lights",
  dipped: "Headlights",
};
const WIPER_NAMES: Record<Wipers, string> = {
  off: "Off",
  intermittent: "Int",
  slow: "Slow",
  fast: "Fast",
};
const PEDAL_NAMES: Record<Pedal, string> = {
  clutch: "Clutch",
  brake: "Brake",
  accelerator: "Accelerator",
};

export function CabinControlsPanel({
  controls,
  onMove,
  className,
}: {
  controls: Controls;
  onMove: (m: Move) => void;
  className?: string;
}) {
  const gears: readonly Gear[] =
    controls.gearbox === "manual" ? MANUAL_GEARS : AUTO_GEARS;
  const pedals: Pedal[] =
    controls.gearbox === "manual"
      ? ["clutch", "brake", "accelerator"]
      : ["brake", "accelerator"];
  return (
    <div
      className={cn(
        "grid gap-x-4 gap-y-2 rounded-soft border border-line bg-surface/95 p-3 text-xs text-foreground shadow-lg backdrop-blur sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      <Group label="Indicators">
        <ToggleGroup
          type="single"
          size="sm"
          value={controls.indicator ?? "off"}
          onValueChange={(v) =>
            v &&
            onMove({
              type: "indicate",
              side: v === "off" ? null : (v as "left" | "right"),
            })
          }
        >
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="off">Off</ToggleGroupItem>
          <ToggleGroupItem value="right">Right</ToggleGroupItem>
        </ToggleGroup>
        <Button
          size="sm"
          variant={controls.hazards ? "amber" : "paper"}
          aria-pressed={controls.hazards}
          onClick={() => onMove({ type: "hazards" })}
        >
          Hazards
        </Button>
      </Group>

      <Group label="Lights">
        <ToggleGroup
          type="single"
          size="sm"
          value={controls.lights}
          onValueChange={(v) =>
            v && onMove({ type: "lights", to: v as Controls["lights"] })
          }
        >
          {LIGHT_SWITCH.map((l) => (
            <ToggleGroupItem key={l} value={l}>
              {LIGHT_NAMES[l]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button
          size="sm"
          variant={controls.fullBeam ? "rush" : "paper"}
          aria-pressed={controls.fullBeam}
          onClick={() => onMove({ type: "fullBeam", on: !controls.fullBeam })}
        >
          Full beam
        </Button>
        <Hold
          label="Flash"
          held={controls.flashing}
          onHold={(on) => onMove({ type: "flash", on })}
        />
      </Group>

      <Group label="Handbrake">
        <Button
          size="sm"
          variant={controls.handbrake ? "rush" : "paper"}
          aria-pressed={controls.handbrake}
          onClick={() => onMove({ type: "handbrake", on: !controls.handbrake })}
        >
          {controls.handbrake ? "On (release)" : "Off (pull up)"}
        </Button>
      </Group>

      <Group label="Pedals (press, press again to lift)">
        {pedals.map((p) => (
          // A pedal stays down until pressed again: with a mouse one hand
          // cannot hold the clutch and move the lever at once.
          <Button
            key={p}
            size="sm"
            variant={controls.pedals[p] ? "rush" : "paper"}
            aria-pressed={controls.pedals[p]}
            onClick={() =>
              onMove({ type: "pedal", pedal: p, down: !controls.pedals[p] })
            }
          >
            {PEDAL_NAMES[p]}
          </Button>
        ))}
      </Group>

      <Group
        label={controls.gearbox === "manual" ? "Gear lever" : "Gear selector"}
      >
        <ToggleGroup
          type="single"
          size="sm"
          value={controls.gear}
          onValueChange={(v) => v && onMove({ type: "gear", to: v as Gear })}
        >
          {gears.map((g) => (
            <ToggleGroupItem key={g} value={g} className="min-w-8">
              {g}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Group>

      <Group label="Wipers and horn">
        <ToggleGroup
          type="single"
          size="sm"
          value={controls.wipers}
          onValueChange={(v) =>
            v && onMove({ type: "wipers", to: v as Wipers })
          }
        >
          {(Object.keys(WIPER_NAMES) as Wipers[]).map((w) => (
            <ToggleGroupItem key={w} value={w}>
              {WIPER_NAMES[w]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Hold
          label="Horn"
          held={controls.horn}
          onHold={(on) => onMove({ type: "horn", on })}
        />
      </Group>
    </div>
  );
}

function Group({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1" aria-label={label}>
      <p className="font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <div className="flex flex-wrap items-center gap-1">{children}</div>
    </section>
  );
}

/** A button held down for as long as a finger, the mouse or Space is. */
function Hold({
  label,
  held,
  onHold,
}: {
  label: string;
  held: boolean;
  onHold: (down: boolean) => void;
}) {
  const down = () => !held && onHold(true);
  const up = () => held && onHold(false);
  return (
    <Button
      size="sm"
      variant={held ? "rush" : "paper"}
      aria-pressed={held}
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && down()}
      onKeyUp={(e) => (e.key === " " || e.key === "Enter") && up()}
      className="touch-none select-none"
    >
      {label}
    </Button>
  );
}
