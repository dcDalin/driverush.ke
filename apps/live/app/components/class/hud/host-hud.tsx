/**
 * The instructor's screen on a computer, laid out as a strategy game
 * (docs/live/game-ui.md, The frame): the top bar for the class and the
 * wheel, the board in the middle with its alerts at the top left and the
 * keys that matter along its foot, the console under the board for what
 * is picked and its orders, and the sidebar the full height for the map,
 * the camera and the room's tabs (Build first). Dark steel all round, so
 * the board is the only bright thing on the screen.
 */
import type { Point } from "@workspace/live-protocol/board";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

import { useClassSchool } from "~/lib/class/school";
import { useClass } from "~/lib/class/store";
import type { LiveClass } from "~/lib/classes";

import { ClassBoard } from "../board/class-board";
import { BoardStatus } from "../board-hud";
import { DrivePad } from "../drive-pad";
import { SidePanel } from "../host/side-panel";
import { StageStrip } from "../host/stage-strip";
import { LessonStrip, SayBox } from "../lesson/lesson-layer";
import { FloatingReactions } from "../reactions";
import { LabelForm } from "../tool-dock";
import { BoardToasts } from "./board-toasts";
import { BuildPanel } from "./build-panel";
import { CommandConsole, PANEL, STEEL } from "./command-console";
import { KeyHints } from "./key-hints";
import { MapView, Minimap } from "./minimap";
import { HostTopBar } from "./top-bar";
import { BoardCompass, ViewControls } from "./view-controls";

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
    <div className="dark flex h-dvh flex-col overflow-hidden bg-game text-ink">
      <HostTopBar liveClass={liveClass} stream={stream} onEnd={onEnd} />
      <LessonStrip staff />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <ClassBoard
            school={school}
            staff
            className="min-h-0 min-w-0 flex-1"
            onLabelAt={(at) => setLabelAt(at)}
          >
            <BoardStatus
              wheel={false}
              className="absolute top-3 left-1/2 -translate-x-1/2 justify-center"
            />
            <div className="pointer-events-none absolute inset-x-2 bottom-12 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
              {labelAt ? (
                <LabelForm at={labelAt} onDone={() => setLabelAt(null)} />
              ) : null}
              <SayBox />
            </div>
            <KeyHints staff className="absolute bottom-2 left-2" />
            <BoardCompass className="absolute right-2 bottom-2" />
            <DrivePad className="bottom-4" />
            <FloatingReactions />
          </ClassBoard>
          <CommandConsole staff className="border-t border-black/80" />
        </div>
        <aside
          aria-label="The room"
          className={cn(
            STEEL,
            "flex w-[272px] shrink-0 flex-col gap-2 border-l border-black/80 p-2 xl:w-[320px]",
          )}
        >
          <div className="flex shrink-0 gap-2">
            <div className="flex w-[112px] shrink-0 flex-col gap-1 xl:w-[136px]">
              <Minimap />
              <MapView />
              <ViewControls />
            </div>
            <div className={cn(PANEL, "min-w-0 flex-1 overflow-hidden p-1.5")}>
              <StageStrip stream={stream} name={name} stacked />
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <SidePanel dense build={<BuildPanel />} />
          </div>
        </aside>
      </div>
      <BoardToasts />
    </div>
  );
}
