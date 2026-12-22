/**
 * The Build panel's Exercise tab (docs/live/exercises.md): what the drive
 * is for, in the instructor's words, then its start and its finish as two
 * steps with a tick once each is on the board, then how it runs (every
 * turn begins at the start). Saved exercises set the board up again in
 * one tap.
 */
import type { Op } from "@workspace/live-protocol/board";
import { EXERCISE_NAME_MAX } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  CheckIcon,
  CloseIcon,
  FinishIcon,
  FocusIcon,
  PinIcon,
  PlusIcon,
  SaveIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import { Label } from "@workspace/ui/components/ui/label";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useEffect, useState } from "react";

import { FINISH, SCHOOL_CAR } from "~/lib/class/board-view";
import { exerciseChanged } from "~/lib/class/exercise";
import { type DragItem, useClass } from "~/lib/class/store";

import { DragPiece } from "../board/piece-icon";

const newOp = (op: Op) => ({
  type: "op" as const,
  clientOpId: crypto.randomUUID(),
  op,
});

/** How close "Show" brings the camera, metres across. */
const SHOW_SPAN = 44;

/** A step's drag tile: a small picture to drag onto the board. */
const TILE =
  "grid size-12 shrink-0 cursor-grab touch-none place-items-center rounded-[4px] border border-line bg-paper-2 bg-[radial-gradient(ellipse_at_50%_35%,rgb(255_255_255/0.12),transparent_70%)] text-ink-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_0_rgb(0_0_0/0.55)] transition-colors hover:border-route-cyan/70 hover:text-ink active:cursor-grabbing";

function Step({
  n,
  done,
  item,
  icon,
  title,
  help,
  children,
}: {
  n: number;
  done: boolean;
  item: DragItem;
  icon: typeof PinIcon;
  title: string;
  help: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-2.5 rounded-[4px] border border-line-soft bg-surface p-2">
      <DragPiece item={item} className={TILE}>
        <Icon icon={icon} size={22} />
      </DragPiece>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <span
            className={cn(
              "grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold",
              done ? "bg-kenya-green text-white" : "bg-paper-3 text-ink-2",
            )}
            aria-hidden
          >
            {done ? <Icon icon={CheckIcon} size={10} /> : n}
          </span>
          {title}
          <span className="sr-only">
            {done ? ", on the board" : ", not yet"}
          </span>
        </p>
        <p className="mt-0.5 text-xs leading-snug text-ink-3">{help}</p>
        {children ? (
          <div className="mt-1.5 flex flex-wrap gap-1">{children}</div>
        ) : null}
      </div>
    </li>
  );
}

export function ExercisePanel() {
  const send = useClass((s) => s.send);
  const select = useClass((s) => s.select);
  const requestView = useClass((s) => s.requestView);
  const setPanel = useClass((s) => s.setPanel);
  const setHostDriving = useClass((s) => s.setHostDriving);
  const exercise = useClass((s) => s.room.exercise);
  const exercises = useClass((s) => s.room.exercises);
  const start = useClass((s) => s.room.board.start);
  const finish = useClass((s) => s.room.board.finish);
  const someoneDriving = useClass(
    (s) => s.room.control.holder !== null || s.hostDriving,
  );

  const [name, setName] = useState(exercise?.name ?? "");
  // Another staffer, or a saved exercise set up, changes the words.
  useEffect(() => setName(exercise?.name ?? ""), [exercise?.name]);
  const commitName = () => {
    if (name.trim() === (exercise?.name ?? "")) return;
    send({ type: "exercise.name", name });
  };

  const saved = exercises.find((e) => e.id === exercise?.id) ?? null;
  const changed = exerciseChanged(saved, exercise, start, finish);
  const ready = !!exercise && !!start;

  const show = (at: { x: number; z: number }, id: string) => {
    requestView({
      kind: "go",
      camera: { x: at.x, z: at.z, w: SHOW_SPAN, h: SHOW_SPAN },
    });
    if (id !== SCHOOL_CAR || !someoneDriving) select(id);
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label
            htmlFor="exercise-name"
            className="font-sans text-sm font-semibold tracking-normal text-ink normal-case"
          >
            What is this drive for?
          </Label>
          {exercise ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs"
              title="Start a new exercise: the words go, the board stays"
              onClick={() => send({ type: "exercise.name", name: "" })}
            >
              <Icon icon={PlusIcon} size={12} />
              New
            </Button>
          ) : null}
        </div>
        <Input
          id="exercise-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitName();
              e.currentTarget.blur();
            }
          }}
          maxLength={EXERCISE_NAME_MAX}
          placeholder="Turn right at the roundabout"
          className="h-9 text-sm"
        />
        <p className="text-xs text-ink-3">
          The class sees it at the top, and the driver hears it with the wheel.
        </p>
      </section>

      <ol className="flex flex-col gap-1.5" aria-label="Set the exercise up">
        <Step
          n={1}
          done={!!start}
          item={{ mark: "start" }}
          icon={PinIcon}
          title="The start"
          help={
            start
              ? "Every turn begins here, facing the arrow."
              : "Drag it onto a lane, where every turn should begin."
          }
        >
          {start ? (
            <Button
              type="button"
              variant="paper"
              size="sm"
              className="h-7 px-2 text-xs"
              title="Go to the start and pick the car, to turn it"
              onClick={() => show(start, SCHOOL_CAR)}
            >
              <Icon icon={FocusIcon} size={13} />
              Show and turn
            </Button>
          ) : null}
        </Step>
        <Step
          n={2}
          done={!!finish}
          item={{ mark: "finish" }}
          icon={FinishIcon}
          title="The finish"
          help={
            finish
              ? "Crossing it tells the class the driver made it."
              : "Drag it onto a road. Leave it off for a free drive."
          }
        >
          {finish ? (
            <>
              <Button
                type="button"
                variant="paper"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => show(finish, FINISH)}
              >
                <Icon icon={FocusIcon} size={13} />
                Show
              </Button>
              <Button
                type="button"
                variant="paper"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  send(newOp({ type: "finish.set", point: null }));
                  select(null);
                }}
              >
                <Icon icon={CloseIcon} size={13} />
                Take it off
              </Button>
            </>
          ) : null}
        </Step>
        <li className="flex gap-2.5 rounded-[4px] border border-line-soft bg-surface p-2">
          <span className="grid size-12 shrink-0 place-items-center rounded-[4px] bg-paper-2 text-ink-3">
            <Icon icon={CarIcon} size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <span
                className="grid size-4 shrink-0 place-items-center rounded-full bg-paper-3 text-[10px] font-bold text-ink-2"
                aria-hidden
              >
                3
              </span>
              Run it
            </p>
            <p className="mt-0.5 text-xs leading-snug text-ink-3">
              {start
                ? "Each learner you hand the wheel starts at the start."
                : "Put the start down first, so every turn begins in the same place."}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Button
                type="button"
                variant="paper"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={!start || someoneDriving}
                onClick={() => setHostDriving(true)}
              >
                Try it yourself
              </Button>
              <Button
                type="button"
                variant="paper"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setPanel("queue")}
              >
                Hand the wheel
              </Button>
            </div>
          </div>
        </li>
      </ol>

      <Button
        type="button"
        size="sm"
        disabled={!ready || !changed}
        title={
          !exercise
            ? "Say what the drive is for first"
            : !start
              ? "Put the start on the board first"
              : undefined
        }
        onClick={() => send({ type: "exercise.save" })}
      >
        <Icon icon={saved && !changed ? CheckIcon : SaveIcon} size={14} />
        {saved && !changed ? "Saved" : saved ? "Save changes" : "Save exercise"}
      </Button>

      <section className="flex flex-col gap-1">
        <p className="text-xs font-semibold text-ink-2">
          Saved exercises ({exercises.length})
        </p>
        {exercises.length ? (
          <ol className="flex flex-col gap-0.5">
            {exercises.map((e, i) => {
              const current = e.id === exercise?.id;
              return (
                <li
                  key={e.id}
                  aria-current={current || undefined}
                  className={cn(
                    "flex items-center gap-1.5 rounded-[3px] py-0.5 pr-0.5 pl-1.5",
                    current && "bg-route-cyan/10 ring-1 ring-route-cyan/40",
                  )}
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded-[3px] bg-paper-3 text-[11px] font-semibold text-ink-2">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {e.name}
                  </span>
                  {current && !changed ? (
                    <span className="px-1.5 text-xs whitespace-nowrap text-route-cyan">
                      On the board
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="paper"
                      size="sm"
                      className="h-6 px-1.5 text-xs"
                      title={
                        current
                          ? "Put its saved start and finish back, as it was"
                          : "Put its start and finish on the board"
                      }
                      onClick={() => send({ type: "exercise.load", id: e.id })}
                    >
                      {current ? "Set up again" : "Set up"}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${e.name}`}
                    onClick={() => send({ type: "exercise.remove", id: e.id })}
                  >
                    <Icon icon={CloseIcon} size={13} />
                  </Button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-xs leading-snug text-ink-3">
            None yet. Save this one to set it up again in one tap.
          </p>
        )}
      </section>
    </div>
  );
}
