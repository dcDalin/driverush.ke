/**
 * How the board is seen (docs/live/live-together.md, The instructor's
 * view): the angle (from above, angled, low), the board turned so a
 * junction is seen from any approach, riding behind the car, and views the
 * instructor named. The instructor's choice is the class's: learners who
 * follow them see it at once. A learner may pick their own, which stops
 * following, as a drag does.
 *
 * The buttons sit under the map (docs/live/game-ui.md, rule 13); only the
 * compass is on the board, and only while the board is turned.
 */
import { isStaffRole, VIEW_NAME_MAX } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  CloseIcon,
  type IconDef,
  RotateIcon,
  SaveIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { cn } from "@workspace/ui/lib/utils";
import { type FormEvent, useState } from "react";

import { ROUNDABOUT } from "~/lib/class/board-view";
import {
  type AngleId,
  angleOf,
  ANGLES,
  facing,
  TURN_STEP,
  turnOf,
} from "~/lib/class/camera-3d";
import { useClass, useClassStore } from "~/lib/class/store";

import { Tip } from "./command-key";

const KEY =
  "grid h-7 cursor-pointer place-items-center rounded-[3px] bg-white/[0.05] text-ink-2 ring-1 ring-white/[0.07] ring-inset hover:bg-white/10 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-route-cyan/20 aria-pressed:text-route-cyan aria-pressed:ring-route-cyan/50";

/** The angles drawn as an eye's line onto the ground. */
const ANGLE_ICON: Record<AngleId, IconDef> = {
  top: { s: "M4 19.5h16M12 4v11M8.5 11.5 12 15l3.5-3.5" },
  angled: { s: "M4 19.5h16M5.5 5.5l9 9M9.5 14.5h5v-5" },
  low: { s: "M4 19.5h16M3 11l13 4.5M11 17.5l5-2-2.5-4.5" },
};

const ANGLE_HELP: Record<AngleId, string> = {
  top: "Straight down, like the map: every lane and line at once.",
  angled: "The usual view: the cars stand up and the roads still read.",
  low: "Near the road, as a driver sees it coming.",
};

/** The needle: where north is on the screen. */
function Needle({ turn, size = 15 }: { turn: number; size?: number }) {
  return (
    <svg
      viewBox="-12 -12 24 24"
      width={size}
      height={size}
      aria-hidden
      style={{ transform: `rotate(${-turn}rad)` }}
      className="transition-transform duration-300"
    >
      <path d="M0 -10 4 1H-4Z" fill="var(--rush)" />
      <path d="M0 10 4 1H-4Z" fill="currentColor" opacity={0.55} />
    </svg>
  );
}

export function ViewControls({ className }: { className?: string }) {
  const requestView = useClass((s) => s.requestView);
  const looking = useClass((s) => s.looking) ?? ROUNDABOUT;
  const follow = useClass((s) => s.follow);
  const chase = useClass((s) => s.chase);
  const turn = turnOf(looking);
  const angle = angleOf(looking);
  const riding = follow === "car" && chase;
  return (
    <div
      role="group"
      aria-label="How the board is seen"
      className={cn("grid grid-cols-4 gap-1", className)}
    >
      <Tip
        label="Turn left"
        cap=","
        help="Turn the board an eighth, to see it from another side."
      >
        <button
          type="button"
          aria-label="Turn the board left"
          disabled={riding}
          onClick={() => requestView({ kind: "turn", by: -TURN_STEP })}
          className={KEY}
        >
          <Icon icon={RotateIcon} size={15} className="-scale-x-100" />
        </button>
      </Tip>
      <Tip
        label={turn === 0 ? "North is up" : "North up"}
        cap="N"
        help={`Facing ${facing(turn)}. Click to put north back at the top.`}
      >
        <button
          type="button"
          aria-label={`Facing ${facing(turn)}. Put north up.`}
          disabled={riding}
          onClick={() => requestView({ kind: "turn", to: 0 })}
          className={KEY}
        >
          <Needle turn={turn} />
        </button>
      </Tip>
      <Tip
        label="Turn right"
        cap="."
        help="Turn the board an eighth the other way."
      >
        <button
          type="button"
          aria-label="Turn the board right"
          disabled={riding}
          onClick={() => requestView({ kind: "turn", by: TURN_STEP })}
          className={KEY}
        >
          <Icon icon={RotateIcon} size={15} />
        </button>
      </Tip>
      <SavedViews />
      {ANGLES.map((a, i) => (
        <Tip
          key={a.id}
          label={a.label}
          cap={i === 0 ? "PgUp" : i === 2 ? "PgDn" : undefined}
          help={ANGLE_HELP[a.id]}
        >
          <button
            type="button"
            aria-label={a.label}
            aria-pressed={riding ? undefined : angle === a.id}
            onClick={() => requestView({ kind: "angle", tilt: a.tilt })}
            className={KEY}
          >
            <Icon icon={ANGLE_ICON[a.id]} size={15} />
          </button>
        </Tip>
      ))}
      <Tip
        label="Behind the car"
        cap="C"
        help="Ride behind the school car and turn with it, the road ahead up the screen: what the driver sees, parked at the start or driving."
      >
        <button
          type="button"
          aria-label="Behind the car"
          aria-pressed={riding}
          onClick={() => requestView({ kind: "chase", on: !riding })}
          className={KEY}
        >
          <Icon icon={CarIcon} size={15} />
        </button>
      </Tip>
    </div>
  );
}

/**
 * Views the instructor named ("North approach", "The car park"): one tap,
 * or keys 1 to 9, and the class goes there. Staff save and remove them;
 * learners may go to them on their own.
 */
function SavedViews() {
  const store = useClassStore();
  const views = useClass((s) => s.room.views);
  const staff = useClass((s) =>
    isStaffRole(s.room.people[s.me]?.role ?? "learner"),
  );
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!staff && views.length === 0) {
    return <span aria-hidden className="h-7" />;
  }
  const save = (e: FormEvent) => {
    e.preventDefault();
    const s = store.getState();
    const now = s.looking ?? ROUNDABOUT;
    const { chase: _, ...camera } = now;
    if (!name.trim()) return;
    s.send({ type: "view.save", name, camera });
    setName("");
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip
        label="Saved views"
        cap="1-9"
        help={
          staff
            ? "Name this view, then bring the class back to it in one tap."
            : "Views your instructor named. Going to one stops following."
        }
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Saved views"
            aria-pressed={open}
            className={cn(KEY, "relative")}
          >
            <Icon icon={SaveIcon} size={15} />
            {views.length ? (
              <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-route-cyan text-[10px] font-bold text-black tabular-nums">
                {views.length}
              </span>
            ) : null}
          </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent
        side="left"
        align="start"
        className="dark w-64 border-white/10 bg-[#0d0f13]/95 p-2 text-ink"
      >
        <p className="px-1 pb-1.5 text-xs font-semibold text-ink-2">
          Saved views
        </p>
        {views.length ? (
          <ol className="flex flex-col gap-0.5">
            {views.map((v, i) => (
              <li key={v.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    store
                      .getState()
                      .requestView({ kind: "go", camera: v.camera });
                    setOpen(false);
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[3px] px-1.5 py-1 text-left text-sm hover:bg-white/10"
                >
                  <kbd className="grid size-5 shrink-0 place-items-center rounded-[3px] bg-white/10 text-[11px] font-semibold text-ink-2">
                    {i + 1}
                  </kbd>
                  <span className="truncate">{v.name}</span>
                </button>
                {staff ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${v.name}`}
                    onClick={() =>
                      store.getState().send({ type: "view.remove", id: v.id })
                    }
                  >
                    <Icon icon={CloseIcon} size={14} />
                  </Button>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-1 pb-2 text-sm text-ink-2">
            None yet. Set the board up as the class should see it, then name it.
          </p>
        )}
        {staff ? (
          <form onSubmit={save} className="mt-2 flex gap-1.5">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={VIEW_NAME_MAX}
              placeholder="North approach"
              aria-label="Name this view"
              className="h-8 text-sm"
            />
            <Button type="submit" size="sm" disabled={!name.trim()}>
              Save
            </Button>
          </form>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/**
 * On the board while it is turned or riding behind the car: which way is
 * up, so a learner never loses north. A tap puts north back up.
 */
export function BoardCompass({ className }: { className?: string }) {
  const looking = useClass((s) => s.looking) ?? ROUNDABOUT;
  const requestView = useClass((s) => s.requestView);
  const turn = turnOf(looking);
  const turned = Math.abs(turn) > 0.05;
  if (!turned && !looking.chase) return null;
  const words = looking.chase ? "Behind the car" : `Facing ${facing(turn)}`;
  return (
    <button
      type="button"
      onClick={() => requestView({ kind: "turn", to: 0 })}
      disabled={!!looking.chase}
      title={looking.chase ? undefined : "Put north back at the top"}
      aria-label={looking.chase ? words : `${words}. Put north up.`}
      className={cn(
        "dark pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-full bg-[#0d0f13]/85 py-1 pr-2.5 pl-1.5 text-xs font-semibold text-ink shadow-lg ring-1 ring-white/10 backdrop-blur disabled:cursor-default",
        className,
      )}
    >
      <span className="grid size-6 place-items-center rounded-full bg-white/10 text-ink-2">
        <Needle turn={turn} size={16} />
      </span>
      {words}
    </button>
  );
}
