/**
 * The instructor's screen on a computer, laid out as a strategy game
 * (docs/live/classroom.md, The game frame): the board fills the middle,
 * a strip along the top says how the class stands, the sidebar holds the
 * map, the camera and the room's tabs (Build first), and the console
 * along the bottom shows what is picked and its orders. Dark steel all
 * round, so the board is the only bright thing on the screen.
 */
import type { Point } from "@workspace/live-protocol/board";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  HandIcon,
  PeopleIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

import { useCounts } from "~/lib/class/hooks";
import { useClassSchool } from "~/lib/class/school";
import { useClass } from "~/lib/class/store";
import type { LiveClass } from "~/lib/classes";

import { ClassBoard } from "../board/class-board";
import { BoardStatus, ZoomControls } from "../board-hud";
import { ClassClock } from "../class-clock";
import { DrivePad } from "../drive-pad";
import { EndClass } from "../host/end-class";
import { SidePanel } from "../host/side-panel";
import { StageStrip } from "../host/stage-strip";
import { FloatingReactions } from "../reactions";
import { LabelForm } from "../tool-dock";
import { BuildPanel } from "./build-panel";
import { CommandConsole, PANEL } from "./command-console";
import { HostKeys } from "./host-keys";
import { Minimap } from "./minimap";

/** A count in the top strip: an icon and a number, loud when it asks. */
function Tally({
  icon,
  n,
  label,
  loud = false,
  onClick,
}: {
  icon: typeof PeopleIcon;
  n: number;
  label: string;
  loud?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={`${n} ${label}`}
      title={label}
      className={cn(
        "h-8 gap-1.5 rounded-sm px-2 font-mono text-sm tabular-nums",
        loud && n > 0 ? "text-amber" : "text-ink-2",
      )}
    >
      <Icon icon={icon} size={16} />
      {n}
    </Button>
  );
}

function TopStrip({
  liveClass,
  onEnd,
}: {
  liveClass: LiveClass;
  onEnd: () => void;
}) {
  const status = useClass((s) => s.room.status);
  const send = useClass((s) => s.send);
  const openPanel = useClass((s) => s.openPanel);
  const counts = useCounts();
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 px-3">
      <div className="min-w-0">
        <h1 className="truncate font-display text-[15px] leading-tight font-semibold text-ink">
          {liveClass.title}
        </h1>
        <p className="truncate text-xs text-ink-3">{liveClass.school}</p>
      </div>
      <ClassClock />
      <div className="ml-auto flex items-center gap-0.5">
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
        <Tally
          icon={CarIcon}
          n={counts.queue}
          label="asking to drive"
          loud
          onClick={() => openPanel("queue")}
        />
      </div>
      {status === "waiting" ? (
        <>
          <p className="text-sm text-ink-3">
            {counts.learners} waiting. They see the board when you start.
          </p>
          <Button
            variant="rush"
            className="rounded-sm"
            onClick={() => send({ type: "class.start" })}
          >
            Start class
          </Button>
        </>
      ) : null}
      <EndClass onEnd={onEnd} started={status === "live"} />
    </header>
  );
}

export function HostHud({
  liveClass,
  name,
  stream,
  onEnd,
}: {
  liveClass: LiveClass;
  name: string;
  stream: MediaStream | null;
  onEnd: () => void;
}) {
  const school = useClassSchool();
  const [labelAt, setLabelAt] = useState<Point | null>(null);
  const setPanel = useClass((s) => s.setPanel);
  // The sidebar opens on Build, as a game's does.
  useEffect(() => setPanel("build"), [setPanel]);
  return (
    <div className="dark flex h-dvh flex-col bg-game text-ink">
      <TopStrip liveClass={liveClass} onEnd={onEnd} />
      <div className="flex min-h-0 flex-1 gap-2 px-2">
        <ClassBoard
          school={school}
          staff
          className="min-h-0 min-w-0 flex-1 rounded-md ring-1 ring-black/70"
          onLabelAt={(at) => setLabelAt(at)}
        >
          <BoardStatus className="absolute top-2 left-2" />
          <ZoomControls className="absolute top-1/2 right-2 -translate-y-1/2" />
          {labelAt ? (
            <div className="absolute inset-x-2 bottom-3 flex justify-center">
              <LabelForm at={labelAt} onDone={() => setLabelAt(null)} />
            </div>
          ) : null}
          <DrivePad className="bottom-4" />
          <FloatingReactions />
        </ClassBoard>
        <aside
          aria-label="The room"
          className="flex w-[372px] shrink-0 flex-col gap-2"
        >
          <div className="flex shrink-0 gap-2">
            <Minimap className="w-[176px] shrink-0" />
            <div className={cn(PANEL, "min-w-0 flex-1 overflow-hidden p-1.5")}>
              <StageStrip stream={stream} name={name} stacked />
            </div>
          </div>
          <div className={cn(PANEL, "min-h-0 flex-1 p-2")}>
            <SidePanel dense build={<BuildPanel />} />
          </div>
        </aside>
      </div>
      <CommandConsole staff keys={<HostKeys stream={stream} />} />
    </div>
  );
}
