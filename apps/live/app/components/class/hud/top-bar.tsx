/**
 * The frame's top bar (docs/live/game-ui.md, rules 2 and 10): the class's
 * state and name at the left, the wheel in the middle (who drives and the
 * turn's time, quiet until its last fifth), and at the right the person's
 * own controls and the way out. One bar for the instructor and for a
 * learner; only what each may do differs.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  FocusIcon,
  HandIcon,
  type IconDef,
  MicIcon,
  MicOffIcon,
  MuteIcon,
  PauseIcon,
  PeopleIcon,
  PlayIcon,
  RecordIcon,
  ScreenIcon,
  SettingsIcon,
  SoundIcon,
  StopIcon,
  VideoIcon,
  VideoOffIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useRef } from "react";

import { useCounts, useTurnLeft } from "~/lib/class/hooks";
import { watching } from "~/lib/class/presence";
import { useClass } from "~/lib/class/store";
import { useTicker } from "~/lib/class/use-ticker";
import { clockLabel, type LiveClass } from "~/lib/classes";

import { EndClass } from "../host/end-class";
import { LeaveClass } from "../learner/learner-parts";
import { FacePile } from "../lesson/lesson-layer";
import { Tip } from "./command-key";

/** The bar's height: everything in it is centred on it. */
const BAR =
  "flex h-11 shrink-0 items-center gap-2 border-b border-black/80 bg-[linear-gradient(to_bottom,rgb(255_255_255/0.045),rgb(255_255_255/0.01))] px-2 shadow-[inset_0_-1px_0_rgb(255_255_255/0.04)]";

/** The way out, a key of the bar like the rest. */
const LEAVE =
  "h-8 rounded-[4px] bg-white/5 px-3 text-xs font-semibold text-ink-2 no-underline ring-1 ring-white/10 ring-inset hover:bg-white/10 hover:text-ink";

/** A thin upright line between groups in the bar. */
function Divider() {
  return <span aria-hidden className="mx-0.5 h-6 w-px bg-white/10" />;
}

/** Live, not started or ended: a dot, a word and the clock. */
function StatusChip() {
  const status = useClass((s) => s.room.status);
  const startedAt = useClass((s) => s.room.startedAt);
  const now = useTicker(1000, status === "live");
  const live = status === "live" && startedAt !== null;
  return (
    <span
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] px-2 text-xs font-semibold tabular-nums",
        live
          ? "bg-rush/15 text-rush ring-1 ring-rush/40 ring-inset"
          : "bg-white/5 text-ink-3 ring-1 ring-white/10 ring-inset",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-full",
          live ? "bg-rush motion-safe:animate-pulse" : "bg-ink-4",
        )}
      />
      {live
        ? `Live ${clockLabel((now - startedAt) / 1000)}`
        : status === "ended"
          ? "Ended"
          : "Not started"}
    </span>
  );
}

function Title({ title, under }: { title: string; under: string }) {
  return (
    <div className="min-w-28 leading-tight">
      <h1 className="truncate text-[13px] font-semibold text-ink">{title}</h1>
      <p className="truncate text-[11px] text-ink-3">{under}</p>
    </div>
  );
}

/** The turn's time left as a bar and m:ss, amber in its last fifth. */
function TurnTimer() {
  const left = useTurnLeft();
  const epoch = useClass((s) => s.room.control.epoch);
  // A turn's length is what was left when it began.
  const total = useRef<{ epoch: number; ms: number }>({ epoch: -1, ms: 1 });
  if (left === null) return null;
  if (total.current.epoch !== epoch || left > total.current.ms) {
    total.current = { epoch, ms: Math.max(left, 1) };
  }
  const share = Math.min(1, left / total.current.ms);
  const late = share < 0.2;
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden
        className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10"
      >
        <span
          className={cn(
            "block h-full rounded-full transition-[width] duration-200",
            late ? "bg-amber" : "bg-kenya-green",
          )}
          style={{ width: `${share * 100}%` }}
        />
      </span>
      <span
        className={cn(
          "w-9 text-xs font-semibold tabular-nums",
          late ? "text-amber" : "text-ink-2",
        )}
      >
        {clockLabel(left / 1000)}
      </span>
    </span>
  );
}

/** Who has the wheel, always in sight; the instructor's take and give. */
function Wheel({ staff }: { staff: boolean }) {
  const holder = useClass((s) => s.room.control.holder);
  const me = useClass((s) => s.me);
  const driver = useClass((s) =>
    s.room.control.holder ? s.room.people[s.room.control.holder]?.name : null,
  );
  const hostDriving = useClass((s) => s.hostDriving);
  const status = useClass((s) => s.room.status);
  const send = useClass((s) => s.send);
  const setHostDriving = useClass((s) => s.setHostDriving);
  const openPanel = useClass((s) => s.openPanel);
  const { queue } = useCounts();

  const who = holder
    ? holder === me
      ? "You're driving"
      : `${driver ?? "A learner"} is driving`
    : staff && hostDriving
      ? "You're driving"
      : "Nobody is driving";

  return (
    <div
      role="status"
      aria-label="The wheel"
      className="flex h-8 shrink-0 items-center gap-2 rounded-[4px] bg-black/30 py-1 pr-1 pl-2.5 ring-1 ring-white/[0.06] ring-inset"
    >
      <Icon
        icon={CarIcon}
        size={16}
        className={holder || hostDriving ? "text-kenya-green" : "text-ink-4"}
      />
      <span
        className={cn(
          "max-w-[18ch] truncate text-xs font-semibold",
          holder || hostDriving ? "text-ink" : "text-ink-3",
        )}
      >
        {who}
      </span>
      <TurnTimer />
      {staff ? (
        holder ? (
          <Tip
            label="Brake"
            help="Stop the learner's car and take the wheel back."
            side="bottom"
          >
            <Button
              size="sm"
              variant="rush"
              className="h-6 gap-1 rounded-[3px] px-2 text-xs"
              onClick={() => send({ type: "control.take" })}
            >
              <Icon icon={StopIcon} size={14} />
              Brake
            </Button>
          </Tip>
        ) : (
          <>
            {queue > 0 ? (
              <button
                type="button"
                onClick={() => openPanel("queue")}
                className="h-6 shrink-0 cursor-pointer rounded-[3px] bg-amber/15 px-2 text-xs font-semibold whitespace-nowrap text-amber ring-1 ring-amber/40 ring-inset hover:bg-amber/25"
              >
                {queue} asking
              </button>
            ) : null}
            <Tip
              label={hostDriving ? "Stop driving" : "Drive"}
              help="Drive the school car yourself, with the arrow keys."
              reason={status !== "live" ? "Start the class first." : undefined}
              side="bottom"
            >
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={hostDriving}
                disabled={status !== "live"}
                onClick={() => setHostDriving(!hostDriving)}
                className={cn(
                  "h-6 rounded-[3px] px-2 text-xs disabled:pointer-events-auto disabled:cursor-not-allowed",
                  hostDriving
                    ? "bg-route-cyan/15 text-route-cyan ring-1 ring-route-cyan/60 ring-inset"
                    : "bg-white/5 text-ink-2 hover:bg-white/10",
                )}
              >
                {hostDriving ? "Stop" : "Drive"}
              </Button>
            </Tip>
          </>
        )
      ) : null}
    </div>
  );
}

/** A small key of the bar: an icon, its word on a wide screen. */
function BarKey({
  icon,
  label,
  help,
  reason,
  active = false,
  warn = false,
  disabled = false,
  onClick,
}: {
  icon: IconDef;
  label: string;
  help: string;
  reason?: string;
  /** On: teal. */
  active?: boolean;
  /** Off where it should be on (a muted mic): amber. */
  warn?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tip label={label} help={help} reason={reason} side="bottom">
      <Button
        variant="ghost"
        size="sm"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "h-8 gap-1.5 rounded-[4px] px-2 text-xs font-medium disabled:pointer-events-auto disabled:cursor-not-allowed",
          active
            ? "bg-route-cyan/15 text-route-cyan ring-1 ring-route-cyan/60 ring-inset hover:bg-route-cyan/20 hover:text-route-cyan"
            : warn
              ? "text-amber hover:bg-amber/10 hover:text-amber"
              : "text-ink-2 hover:bg-white/10 hover:text-ink",
        )}
      >
        <Icon icon={icon} size={16} />
        {/* Words only where the class's title still reads beside them
            (at 1280 px they squeezed it to "T-j..."). */}
        <span className="hidden min-[88rem]:inline">{label}</span>
      </Button>
    </Tip>
  );
}

/** A count that asks for attention: amber when it is not nothing. */
function Tally({
  icon,
  n,
  label,
  onClick,
  loud = false,
}: {
  icon: IconDef;
  n: number;
  label: string;
  onClick: () => void;
  loud?: boolean;
}) {
  return (
    <Tip label={`${n} ${label}`} help="Opens the room." side="bottom">
      <button
        type="button"
        onClick={onClick}
        aria-label={`${n} ${label}`}
        className={cn(
          "flex h-8 cursor-pointer items-center gap-1 rounded-[4px] px-1.5 text-xs font-semibold tabular-nums hover:bg-white/10",
          loud && n > 0 ? "text-amber" : "text-ink-3",
        )}
      >
        <Icon icon={icon} size={16} />
        {n}
      </button>
    </Tip>
  );
}

/**
 * Learners with the class out of sight (another app, the phone locked):
 * amber, with their names, so the instructor can call them back.
 */
function AwayTally() {
  const names = useClass((s) =>
    watching(s.room)
      .away.map((p) => p.name)
      .join(", "),
  );
  const openPanel = useClass((s) => s.openPanel);
  const n = names ? names.split(", ").length : 0;
  if (!n) return null;
  return (
    <Tip
      label={n === 1 ? "1 learner away" : `${n} learners away`}
      help={`Not looking at the class now: ${names}.`}
      side="bottom"
    >
      <button
        type="button"
        onClick={() => openPanel("people")}
        className="flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[4px] bg-amber/10 px-2 text-xs font-semibold text-amber tabular-nums ring-1 ring-amber/40 ring-inset hover:bg-amber/15"
      >
        {n} away
      </button>
    </Tip>
  );
}

function Bar({
  left,
  right,
  staff,
}: {
  left: ReactNode;
  right: ReactNode;
  staff: boolean;
}) {
  return (
    <header className={BAR}>
      <div className="flex min-w-0 flex-1 items-center gap-2">{left}</div>
      <Wheel staff={staff} />
      <div className="flex shrink-0 items-center justify-end gap-0.5">
        {right}
      </div>
    </header>
  );
}

export function HostTopBar({
  liveClass,
  stream,
  onEnd,
}: {
  liveClass: LiveClass;
  stream: MediaStream | null;
  onEnd: () => void;
}) {
  const me = useClass((s) => s.room.people[s.me]);
  const camOn = useClass((s) => s.camOn);
  const setCamOn = useClass((s) => s.setCamOn);
  const world = useClass((s) => s.room.board.world);
  const recording = useClass((s) => s.room.recording);
  const status = useClass((s) => s.room.status);
  const send = useClass((s) => s.send);
  const requestView = useClass((s) => s.requestView);
  const openPanel = useClass((s) => s.openPanel);
  const counts = useCounts();
  const presenting = useClass((s) => s.room.presenter === s.me);
  const hasCamera = Boolean(stream?.getVideoTracks().length);
  const setWorld = (change: Partial<typeof world>) =>
    send({
      type: "op",
      clientOpId: crypto.randomUUID(),
      op: { type: "world.set", world: change },
    });
  const nextSpeed =
    world.timeScale === 1 ? 0.5 : world.timeScale === 0.5 ? 0.25 : 1;
  const speedSaid =
    world.timeScale === 1 ? "1×" : world.timeScale === 0.5 ? "½×" : "¼×";

  return (
    <Bar
      staff
      left={
        <>
          <StatusChip />
          <Title title={liveClass.title} under={liveClass.school} />
          <FacePile className="ml-1 hidden 2xl:flex" />
          <AwayTally />
          <span className="ml-1 hidden items-center 2xl:flex">
            <Tally
              icon={PeopleIcon}
              n={counts.learners}
              label="learners in the room"
              onClick={() => openPanel("people")}
            />
            <Tally
              icon={HandIcon}
              n={counts.hands}
              label="hands up"
              loud
              onClick={() => openPanel("hands")}
            />
          </span>
        </>
      }
      right={
        <>
          <BarKey
            icon={me?.mic ? MicIcon : MicOffIcon}
            label={me?.mic ? "Mic on" : "Muted"}
            help={
              me?.mic
                ? "Everyone hears you. Click to go quiet."
                : "Nobody hears you. Click to talk."
            }
            warn={!me?.mic}
            onClick={() => send({ type: "mic", on: !me?.mic })}
          />
          <BarKey
            icon={camOn ? VideoIcon : VideoOffIcon}
            label="Camera"
            help="Your camera, at the top of the sidebar."
            reason={hasCamera ? undefined : "No camera was found."}
            active={hasCamera && camOn}
            disabled={!hasCamera}
            onClick={() => setCamOn(!camOn)}
          />
          <Divider />
          <BarKey
            icon={world.paused ? PlayIcon : PauseIcon}
            label={world.paused ? "Play" : "Pause"}
            help="Stop the board's traffic and the driven car for everyone."
            active={world.paused}
            onClick={() => setWorld({ paused: !world.paused })}
          />
          <BarKey
            icon={SettingsIcon}
            label={`Speed ${speedSaid}`}
            help="Slow the board down to talk a moment through."
            active={world.timeScale !== 1}
            onClick={() => setWorld({ timeScale: nextSpeed })}
          />
          <BarKey
            icon={FocusIcon}
            label="Look here"
            help="Everyone's view comes to yours. They can look away again."
            onClick={() => requestView({ kind: "focus" })}
          />
          <BarKey
            icon={ScreenIcon}
            label={presenting ? "Presenting" : "Present"}
            help={
              presenting
                ? "Every learner sees what you see and can't look away. Click to let them go."
                : "Every learner follows your view, and stays with it until you stop."
            }
            active={presenting}
            disabled={status !== "live"}
            reason={status !== "live" ? "Start the class first." : undefined}
            onClick={() => send({ type: "present", on: !presenting })}
          />
          <BarKey
            icon={RecordIcon}
            label={recording ? "Recording" : "Record"}
            help="Keep the class to watch again."
            active={recording}
            onClick={() => send({ type: "recording", on: !recording })}
          />
          <Divider />
          {status === "waiting" ? (
            <Button
              variant="rush"
              size="sm"
              className="h-8 rounded-[4px] px-3"
              onClick={() => send({ type: "class.start" })}
            >
              Start class
            </Button>
          ) : null}
          <EndClass
            onEnd={onEnd}
            started={status === "live"}
            className={
              status === "live" ? "h-8 rounded-[4px] px-3 text-xs" : LEAVE
            }
          />
        </>
      }
    />
  );
}

export function LearnerTopBar({
  liveClass,
  onLeave,
}: {
  liveClass: LiveClass;
  onLeave: () => void;
}) {
  const me = useClass((s) => s.room.people[s.me]);
  const sound = useClass((s) => s.sound);
  const dataSaver = useClass((s) => s.dataSaver);
  const send = useClass((s) => s.send);
  const setSound = useClass((s) => s.setSound);
  const setDataSaver = useClass((s) => s.setDataSaver);
  return (
    <Bar
      staff={false}
      left={
        <>
          <StatusChip />
          <Title
            title={liveClass.title}
            under={`${liveClass.instructor}, ${liveClass.school}`}
          />
          <FacePile className="ml-2 hidden lg:flex" />
        </>
      }
      right={
        <>
          {me?.perms.speak ? (
            <BarKey
              icon={me.mic ? MicIcon : MicOffIcon}
              label={me.mic ? "Mic on" : "Muted"}
              help="The instructor let you talk to the class."
              active={me.mic}
              onClick={() => send({ type: "mic", on: !me.mic })}
            />
          ) : (
            <BarKey
              icon={MicOffIcon}
              label="Mic off"
              help="Your microphone is off."
              reason="The instructor turns it on when it is your turn to speak."
              disabled
              onClick={() => undefined}
            />
          )}
          <BarKey
            icon={sound ? SoundIcon : MuteIcon}
            label={sound ? "Sound" : "Sound off"}
            help="The class's sound on this screen."
            warn={!sound}
            onClick={() => setSound(!sound)}
          />
          <BarKey
            icon={dataSaver ? VideoOffIcon : VideoIcon}
            label="Save data"
            help="No video: the board and the voice only."
            active={dataSaver}
            onClick={() => setDataSaver(!dataSaver)}
          />
          <Divider />
          <LeaveClass onLeave={onLeave} className={LEAVE} />
        </>
      }
    />
  );
}
