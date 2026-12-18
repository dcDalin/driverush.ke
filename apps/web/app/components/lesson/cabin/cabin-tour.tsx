/**
 * `<CabinTour id parts="steering-wheel handbrake clutch" ordered?>Tap each
 * control to see it work.</CabinTour>`: the car's cabin in 3D (chapter 5),
 * with a pin on each part. The learner taps a part, on the car, its pin or
 * its name under the cabin; the camera turns to it, it works (a pedal goes
 * down, the handbrake lets off, the indicator ticks) and its one job shows
 * (`parts.ts`). Done when every part has been looked at. Not scored.
 *
 * `signal="left"`: the indicator ticks left (it ticks right by default).
 * `inFirst`: the gear lever goes into first and stays (leaving the car on
 * a slope); by default it goes back to neutral.
 *
 * `ordered`: the parts are a drill (the cockpit drill's seat, mirrors,
 * belt): only the next one is open, and the camera turns to it.
 *
 * A phone that cannot draw the cabin gets the same parts as a list.
 */
import "../kit/deck.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import {
  type CabinPart,
  cabinPartsOf,
  type CabinShotName,
  shotForAll,
} from "~/lib/lesson/cabin/parts";

import { useFeel } from "../feel";
import { useRevealRef } from "../glide";
import { Prompt } from "../kit/parts";
import { useBlock } from "../lesson-runtime";
import { said } from "../why";
import type { SceneAsk } from "../world3d/scene-cue";
import { type CabinPin, CabinStage, useCabinControls } from "./cabin-stage";

/** A part's own shot: the closest that shows it. */
const shotOf = (p: CabinPart): CabinShotName => p.seen[0] ?? "view";

export function CabinTour({
  parts: list,
  ordered = false,
  shot: firstShot,
  signal = "right",
  inFirst = false,
  children,
}: {
  id: string;
  parts: string;
  ordered?: boolean;
  /** The opening shot; else the closest that shows the first part. */
  shot?: CabinShotName;
  /** Which way the indicator ticks (`left` for pulling in to the kerb). */
  signal?: "left" | "right";
  /** The gear lever stays in first once worked. */
  inFirst?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const feel = useFeel();
  const parts = React.useMemo(() => cabinPartsOf(list), [list]);
  const [seen, setSeen] = React.useState<string[]>(
    () => (block.savedState as string[] | undefined) ?? [],
  );
  const all = block.settled || parts.every((p) => seen.includes(p.id));
  const next = ordered ? parts.find((p) => !seen.includes(p.id)) : undefined;
  const [current, setCurrent] = React.useState<CabinPart | null>(null);
  const [shot, setShot] = React.useState<CabinShotName>(
    () =>
      firstShot ??
      (ordered && parts[0] ? shotOf(parts[0]) : shotForAll(parts)) ??
      (parts[0] ? shotOf(parts[0]) : "view"),
  );
  const [failed, setFailed] = React.useState(false);
  const { controls, warnBrake, work } = useCabinControls(
    block.sound,
    signal,
    inFirst,
  );
  const { active, result, complete, setFooter, save } = block;

  React.useEffect(() => {
    if (!active || result) return;
    if (all) {
      complete({ score: 100, tries: 0, revealed: false });
    } else {
      setFooter({
        tone: "neutral",
        message: ordered
          ? `Tap each part in turn (${seen.length} of ${parts.length}).`
          : `Tap each part to see it work (${seen.length} of ${parts.length}).`,
      });
    }
  }, [
    active,
    result,
    all,
    seen.length,
    parts.length,
    ordered,
    complete,
    setFooter,
  ]);

  // In a drill, the camera turns to the next part once this one is done.
  const turn = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(turn.current), []);

  const visit = (p: CabinPart) => {
    if (ordered && next && p.id !== next.id && !seen.includes(p.id)) return;
    feel("tap");
    setCurrent(p);
    setShot(shotOf(p));
    work(p);
    if (!seen.includes(p.id)) {
      const after = [...seen, p.id];
      setSeen(after);
      save(after);
      const coming = ordered
        ? parts.find((q) => !after.includes(q.id))
        : undefined;
      window.clearTimeout(turn.current);
      if (coming && shotOf(coming) !== shotOf(p)) {
        turn.current = window.setTimeout(() => setShot(shotOf(coming)), 2600);
      }
    }
  };

  const reveal = useRevealRef<HTMLDivElement>(current?.id ?? "");
  const number = (p: CabinPart) => parts.indexOf(p) + 1;
  const stateOf = (p: CabinPart) =>
    current?.id === p.id
      ? "now"
      : seen.includes(p.id) || all
        ? "seen"
        : next && next.id !== p.id
          ? "later"
          : "new";
  const pins: CabinPin[] = parts
    .filter((p) => p.seen.includes(shot))
    .filter((p) => !ordered || all || seen.includes(p.id) || p.id === next?.id)
    .map((p) => ({
      part: p,
      label:
        seen.includes(p.id) && current?.id !== p.id ? (
          <Icon icon={CheckIcon} size={14} />
        ) : (
          number(p)
        ),
      state: stateOf(p),
      name: `${number(p)}: ${p.name}`,
      onClick: () => visit(p),
    }));

  const ask: SceneAsk | null =
    active && !all
      ? {
          text:
            ordered && next
              ? `Tap the ${next.name.toLowerCase()}`
              : "Tap a part",
          point: "none",
        }
      : null;

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children}</Prompt>
      {failed ? null : (
        <CabinStage
          label={`The driver's seat of a car, looking at ${parts.map((p) => p.name.toLowerCase()).join(", ")}.`}
          shot={shot}
          controls={controls}
          warnBrake={warnBrake}
          pins={pins}
          taps={parts}
          onTap={visit}
          ask={ask}
          sound={block.sound}
          onFail={() => setFailed(true)}
        />
      )}
      <div
        ref={reveal}
        aria-live="polite"
        className="cabin-caption flex flex-col gap-0.5"
      >
        {current ? (
          <>
            <p key={current.id} className="lt-small m-0 font-semibold text-ink">
              {current.name}
            </p>
            <p className="lt-small m-0 text-ink-2">{said(current.job)}</p>
          </>
        ) : (
          <p className="lt-small m-0 text-ink-2">
            {ordered && next
              ? `Start with the ${next.name.toLowerCase()}.`
              : "Tap a part on the car, or its name below."}
          </p>
        )}
      </div>
      <div role="group" aria-label="The parts" className="flex flex-wrap gap-2">
        {parts.map((p) => {
          const done = seen.includes(p.id) || all;
          const locked = ordered && !done && next?.id !== p.id;
          return (
            <Button
              key={p.id}
              type="button"
              variant="ghost"
              disabled={locked}
              aria-pressed={current?.id === p.id}
              data-matched={done && current?.id !== p.id ? "" : undefined}
              style={{ "--deck-hue": "var(--success)" } as React.CSSProperties}
              onClick={() => visit(p)}
              className={cn(
                "deck-card deck-card-sm lesson-press lt-small relative h-auto min-h-11 gap-1.5 border-0 px-3.5 py-2 font-semibold whitespace-normal text-ink",
                done && current?.id !== p.id && "text-success-strong",
                locked && "opacity-55",
              )}
            >
              <span aria-hidden className="deck-card-frame" />
              <span className="relative inline-flex items-center gap-1.5">
                {done ? (
                  <Icon icon={CheckIcon} size={14} />
                ) : (
                  <span className="text-ink-2 tabular-nums">{number(p)}</span>
                )}
                {p.name}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
