import { rulesSaid } from "@workspace/board-core/rules";
import { allOn } from "@workspace/board-core/rules";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  FocusIcon,
  GridIcon,
  MinusIcon,
  PauseIcon,
  PlusIcon,
  PointerIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";

import { ROUNDABOUT, timeLeft, WHOLE_BOARD } from "~/lib/class/board-view";
import { useTurnLeft } from "~/lib/class/hooks";
import { type Follow, useClass } from "~/lib/class/store";

/** Zoom in and out, and the whole board, at the board's corner. */
export function ZoomControls({ className }: { className?: string }) {
  const requestView = useClass((s) => s.requestView);
  const button =
    "size-10 rounded-xl bg-surface/95 shadow-md backdrop-blur hover:bg-surface";
  return (
    <div
      className={cn("flex flex-col gap-1.5", className)}
      role="group"
      aria-label="Zoom"
    >
      <Button
        variant="ghost"
        size="icon"
        className={button}
        aria-label="Closer"
        onClick={() => requestView({ kind: "zoom", factor: 1.4 })}
      >
        <Icon icon={PlusIcon} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={button}
        aria-label="Further"
        onClick={() => requestView({ kind: "zoom", factor: 1 / 1.4 })}
      >
        <Icon icon={MinusIcon} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={button}
        aria-label="The whole board"
        onClick={() => requestView({ kind: "go", camera: WHOLE_BOARD })}
      >
        <Icon icon={GridIcon} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={button}
        aria-label="The roundabout"
        onClick={() => requestView({ kind: "go", camera: ROUNDABOUT })}
      >
        <Icon icon={FocusIcon} />
      </Button>
    </div>
  );
}

const FOLLOW: { value: Follow; label: string; icon: typeof CarIcon }[] = [
  { value: "instructor", label: "Instructor", icon: PointerIcon },
  { value: "car", label: "The car", icon: CarIcon },
  { value: "free", label: "My own", icon: GridIcon },
];

/** A learner's camera: with the instructor, with the car, or their own. */
export function FollowSwitch({ className }: { className?: string }) {
  const follow = useClass((s) => s.follow);
  const setFollow = useClass((s) => s.setFollow);
  const hasCar = useClass((s) => Boolean(s.room.car || s.localCar));
  return (
    <div
      role="radiogroup"
      aria-label="Camera"
      className={cn(
        "flex gap-0.5 rounded-full bg-surface/95 p-1 text-xs shadow-md backdrop-blur",
        className,
      )}
    >
      {FOLLOW.map((f) => (
        <button
          key={f.value}
          type="button"
          role="radio"
          aria-checked={follow === f.value}
          disabled={f.value === "car" && !hasCar}
          onClick={() => setFollow(f.value)}
          className={cn(
            "flex items-center gap-1 rounded-full px-2.5 py-1.5 font-semibold whitespace-nowrap transition-colors disabled:opacity-40",
            follow === f.value
              ? "bg-ink text-paper"
              : "text-ink-2 hover:bg-paper-2",
          )}
        >
          <Icon icon={f.icon} size={14} />
          {f.label}
        </button>
      ))}
    </div>
  );
}

/**
 * What the board is doing, along its top: who drives and for how long,
 * paused or slowed, the rules not judged, the referee off.
 */
export function BoardStatus({
  className,
  wheel = true,
}: {
  className?: string;
  /** Who drives, too; the game frame says it in its top bar. */
  wheel?: boolean;
}) {
  const holder = useClass((s) => s.room.control.holder);
  const me = useClass((s) => s.me);
  const driver = useClass((s) =>
    s.room.control.holder ? s.room.people[s.room.control.holder]?.name : null,
  );
  const hostDriving = useClass(
    (s) => s.hostDriving && s.room.control.holder === null,
  );
  const world = useClass((s) => s.room.board.world);
  const rules = useClass((s) => s.room.rules);
  const left = useTurnLeft();
  return (
    <div
      className={cn(
        "pointer-events-none flex flex-wrap items-center gap-1.5",
        className,
      )}
      aria-live="polite"
    >
      {!wheel ? null : holder ? (
        <Badge variant="ink" className="shadow-md">
          <Icon icon={CarIcon} />
          {holder === me ? "You are driving" : `${driver} is driving`}
          {left !== null ? (
            <span className="tabular-nums opacity-90">· {timeLeft(left)}</span>
          ) : null}
        </Badge>
      ) : hostDriving ? (
        <Badge variant="ink" className="shadow-md">
          <Icon icon={CarIcon} />
          You are driving
        </Badge>
      ) : null}
      {world.paused ? (
        <Badge variant="amber" className="shadow-md">
          <Icon icon={PauseIcon} />
          Paused
        </Badge>
      ) : world.timeScale !== 1 ? (
        <Badge variant="amber" className="shadow-md">
          {world.timeScale === 0.5 ? "½×" : "¼×"} speed
        </Badge>
      ) : null}
      {!world.referee ? (
        <Badge variant="cream" className="shadow-md">
          Referee off
        </Badge>
      ) : !allOn(rules) ? (
        <Badge variant="cream" className="shadow-md">
          {rulesSaid(rules)}
        </Badge>
      ) : null}
    </div>
  );
}
