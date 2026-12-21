/**
 * A learner's screen on a computer, the same game frame as the
 * instructor's (docs/live/classroom.md, The learner's screen): the board
 * in the middle, the map, the instructor and the chat in the sidebar, and
 * the console along the bottom. The console says where the learner stands
 * (watching, in line, driving), what a picked piece is, the tools the
 * instructor allows, and the learner's own keys.
 */
import type { Point } from "@workspace/live-protocol/board";
import { queuePlace } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import { VideoOffIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";

import { VideoTile } from "~/components/room/video-tile";
import { useClassSchool } from "~/lib/class/school";
import { useClass, useDriving } from "~/lib/class/store";
import type { LiveClass } from "~/lib/classes";

import { ClassBoard } from "../board/class-board";
import { BoardStatus } from "../board-hud";
import { DrivePad } from "../drive-pad";
import { ClassOverlays } from "../learner/learner-parts";
import { PollCard } from "../learner/poll-card";
import { ChatAndNotes } from "../lesson/chat-and-notes";
import { CatchUpCard, FollowFrame, LessonStrip } from "../lesson/lesson-layer";
import { FloatingReactions } from "../reactions";
import { LabelForm } from "../tool-dock";
import { BoardToasts } from "./board-toasts";
import {
  CarPicture,
  CommandConsole,
  type Idle,
  PANEL,
  STEEL,
} from "./command-console";
import { KeyHints } from "./key-hints";
import { LearnerKeys } from "./learner-keys";
import { MapView, Minimap } from "./minimap";
import { LearnerTopBar } from "./top-bar";
import { BoardCompass, ViewControls } from "./view-controls";

/** What the console says about this learner when nothing is picked. */
function useStanding(instructor: string): Idle {
  const driving = useDriving();
  const place = useClass((s) => queuePlace(s.room.people, s.me));
  const hand = useClass((s) => Boolean(s.room.people[s.me]?.hand));
  const follow = useClass((s) => s.follow);
  const status = useClass((s) => s.room.status);
  const portrait = <CarPicture model="saloon" />;
  if (status === "waiting") {
    return {
      portrait,
      title: "Waiting to start",
      lines: [`${instructor} is getting the board ready.`],
    };
  }
  if (driving) {
    return {
      portrait,
      title: "You're driving",
      lines: [
        "Arrow keys or W A S D. Let go to slow down.",
        "Reach the chequered line to finish.",
      ],
    };
  }
  const seeing =
    follow === "instructor"
      ? `You see what ${instructor} sees.`
      : follow === "car"
        ? "You ride behind the school car."
        : "You look round by yourself. Drag, scroll or pinch.";
  if (place !== null) {
    return {
      portrait,
      title: place === 1 ? "Next to drive" : `No. ${place} in line to drive`,
      lines: [seeing, "Get ready: the wheel comes to you."],
    };
  }
  return {
    portrait,
    title: hand ? "Your hand is up" : "Watching",
    lines: [seeing, "Click a piece to see what it is."],
  };
}

export function LearnerHud({
  liveClass,
  onLeave,
}: {
  liveClass: LiveClass;
  onLeave: () => void;
}) {
  const school = useClassSchool();
  const dataSaver = useClass((s) => s.dataSaver);
  const talking = useClass((s) =>
    Object.values(s.room.people).some((p) => p.role === "host" && p.mic),
  );
  const driving = useDriving();
  const [labelAt, setLabelAt] = useState<Point | null>(null);
  const standing = useStanding(liveClass.instructor);

  return (
    <div className="dark flex h-dvh flex-col overflow-hidden bg-game text-ink">
      <LearnerTopBar liveClass={liveClass} onLeave={onLeave} />
      <LessonStrip staff={false} />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <ClassBoard
            school={school}
            staff={false}
            className="min-h-0 min-w-0 flex-1"
            onLabelAt={(at) => setLabelAt(at)}
          >
            <BoardStatus
              wheel={false}
              className="absolute top-3 left-1/2 -translate-x-1/2 justify-center"
            />
            <FollowFrame />
            <div className="pointer-events-none absolute inset-x-2 bottom-12 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
              {labelAt ? (
                <LabelForm at={labelAt} onDone={() => setLabelAt(null)} />
              ) : null}
              <CatchUpCard />
              {driving ? null : <PollCard />}
            </div>
            <KeyHints staff={false} className="absolute bottom-2 left-2" />
            <BoardCompass className="absolute right-2 bottom-2" />
            <DrivePad className="bottom-4" />
            <FloatingReactions />
            <ClassOverlays instructor={liveClass.instructor} />
          </ClassBoard>
          <CommandConsole
            staff={false}
            keys={<LearnerKeys />}
            idle={standing}
            className="border-t border-black/80"
          />
        </div>
        <aside
          aria-label="Instructor and chat"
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
            <div
              className={cn(
                PANEL,
                "flex min-w-0 flex-1 flex-col gap-1.5 overflow-hidden p-1.5",
              )}
            >
              {dataSaver ? (
                <div className="grid aspect-video place-items-center rounded-[3px] bg-black/40 text-center text-xs text-ink-3">
                  <span className="flex flex-col items-center gap-1">
                    <Icon icon={VideoOffIcon} size={18} />
                    Video off to save data
                  </span>
                </div>
              ) : (
                <VideoTile
                  stream={null}
                  name={liveClass.instructor}
                  mirrored={false}
                  className={cn(
                    "w-full rounded-[3px]",
                    talking && "ring-2 ring-kenya-green",
                  )}
                />
              )}
              <p className="flex items-center gap-1.5 truncate px-0.5 text-xs font-semibold text-ink">
                {liveClass.instructor}
                <span
                  className={cn(
                    "font-medium",
                    talking ? "text-kenya-green" : "text-ink-3",
                  )}
                >
                  {talking ? "talking" : "instructor"}
                </span>
              </p>
            </div>
          </div>
          <ChatAndNotes
            className={cn(PANEL, "flex min-h-0 flex-1 flex-col p-2")}
          />
        </aside>
      </div>
      <BoardToasts />
    </div>
  );
}
