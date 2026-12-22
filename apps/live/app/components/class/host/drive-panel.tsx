import { driveQueue } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  FinishIcon,
  StopIcon,
  WarningIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Label } from "@workspace/ui/components/ui/label";
import { Progress } from "@workspace/ui/components/ui/progress";
import { Slider } from "@workspace/ui/components/ui/slider";
import { useMemo } from "react";

import { timeLeft } from "~/lib/class/board-view";
import { useTurnLeft } from "~/lib/class/hooks";
import { useClass } from "~/lib/class/store";

import { PanelHeading } from "../setting-row";
import { Empty, PersonAvatar } from "./people-panel";

/**
 * The wheel (docs/live/realtime-protocol.md, Control): who drives and for
 * how long, the brake, how long a turn is, and who asked to drive, first
 * asked first.
 */
export function DrivePanel() {
  const people = useClass((s) => s.room.people);
  const control = useClass((s) => s.room.control);
  const minutes = useClass((s) => s.room.turnMinutes);
  const hostDriving = useClass((s) => s.hostDriving);
  const send = useClass((s) => s.send);
  const setHostDriving = useClass((s) => s.setHostDriving);
  const setPanel = useClass((s) => s.setPanel);
  const hasStart = useClass((s) => s.room.board.start !== null);
  const exercise = useClass((s) => s.room.exercise?.name ?? null);
  const queue = useMemo(() => driveQueue(people), [people]);
  const driver = control.holder ? people[control.holder] : null;
  const left = useTurnLeft();
  // A turn given more time is still a full bar at its longest.
  const total = Math.max(minutes * 60_000, left ?? 0);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {driver ? (
        <section className="rounded-2xl border border-rush/30 bg-rush/5 p-3">
          <div className="flex items-center gap-2.5">
            <PersonAvatar person={driver} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {driver.name} is driving
              </p>
              <p className="text-xs text-ink-3 tabular-nums">
                {left !== null ? `${timeLeft(left)} left` : ""}
              </p>
            </div>
          </div>
          {left !== null ? (
            <Progress
              value={Math.min(100, (left / total) * 100)}
              className="mt-3 h-1.5"
              aria-label="Time left on the wheel"
            />
          ) : null}
          <div className="mt-3 flex gap-2">
            <Button
              variant="paper"
              size="sm"
              className="flex-1"
              title="One more minute on the wheel"
              onClick={() => send({ type: "control.extend", minutes: 1 })}
            >
              One more minute
            </Button>
            <Button
              variant="ink"
              size="sm"
              className="flex-1"
              onClick={() => send({ type: "control.take" })}
            >
              <Icon icon={StopIcon} />
              Take back
            </Button>
          </div>
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <span className="grid size-9 place-items-center rounded-full bg-paper-2">
            <Icon icon={CarIcon} size={18} />
          </span>
          <p className="min-w-0 flex-1 text-sm text-ink-2">
            {hostDriving ? "You are driving." : "Nobody is driving."}
          </p>
          <Button
            size="sm"
            variant={hostDriving ? "ink" : "paper"}
            onClick={() => setHostDriving(!hostDriving)}
          >
            {hostDriving ? "Stop" : "Drive it myself"}
          </Button>
        </section>
      )}

      {/* What the next turn is for, and where it begins (docs/live/exercises.md). */}
      {hasStart ? (
        <p className="flex items-start gap-2 px-1 text-xs leading-snug text-ink-3">
          <Icon icon={FinishIcon} size={14} className="mt-px shrink-0" />
          <span>
            {exercise ? (
              <>
                <span className="font-semibold text-ink-2">
                  {exercise}.
                </span>{" "}
              </>
            ) : null}
            Each turn begins at the start.
          </span>
        </p>
      ) : (
        <div className="flex items-start gap-2 rounded-xl border border-amber/40 bg-amber/10 p-2.5 text-xs leading-snug text-ink-2">
          <Icon icon={WarningIcon} size={14} className="mt-px shrink-0" />
          <p className="min-w-0 flex-1">
            No start on the board, so a turn begins wherever the car stands.{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-ink underline underline-offset-2"
              onClick={() => setPanel("build")}
            >
              Set the exercise up
            </button>
          </p>
        </div>
      )}

      <div className="px-1">
        <div className="mb-2 flex items-center justify-between">
          <Label
            htmlFor="turn-minutes"
            className="font-sans text-sm font-medium tracking-normal text-ink normal-case"
          >
            A turn on the wheel
          </Label>
          <span className="text-sm font-semibold text-ink tabular-nums">
            {minutes} min
          </span>
        </div>
        <Slider
          id="turn-minutes"
          min={1}
          max={10}
          step={1}
          value={[minutes]}
          onValueChange={([value]) =>
            value && send({ type: "turn.minutes", minutes: value })
          }
          aria-label="Minutes a turn lasts"
        />
      </div>

      <section className="flex min-h-0 flex-1 flex-col gap-2">
        <PanelHeading>Asked to drive ({queue.length})</PanelHeading>
        {queue.length === 0 ? (
          <Empty
            icon={CarIcon}
            title="Nobody in line"
            text="Learners who tap Ask to drive line up here."
          />
        ) : (
          <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
            {queue.map((p, i) => (
              <li
                key={p.id}
                className="flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2"
              >
                <span className="w-5 text-center text-sm font-bold text-ink-3">
                  {i + 1}
                </span>
                <PersonAvatar person={p} />
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                  {p.name}
                </p>
                <Button
                  size="sm"
                  variant={i === 0 ? "ink" : "paper"}
                  onClick={() =>
                    send({ type: "control.give", userId: p.id, minutes })
                  }
                >
                  {driver ? "Next" : "Give the wheel"}
                </Button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
