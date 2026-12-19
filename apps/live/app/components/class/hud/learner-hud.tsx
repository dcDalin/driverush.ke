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
import { BoardStatus, ZoomControls } from "../board-hud";
import { Chat } from "../chat";
import { ClassClock } from "../class-clock";
import { DrivePad } from "../drive-pad";
import { ClassOverlays, LeaveClass } from "../learner/learner-parts";
import { PollCard } from "../learner/poll-card";
import { FloatingReactions } from "../reactions";
import { LabelForm } from "../tool-dock";
import {
  CarPicture,
  CommandConsole,
  type Idle,
  PANEL,
} from "./command-console";
import { LearnerKeys } from "./learner-keys";
import { Minimap } from "./minimap";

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

function TopStrip({
  liveClass,
  onLeave,
}: {
  liveClass: LiveClass;
  onLeave: () => void;
}) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 px-3">
      <div className="min-w-0">
        <h1 className="truncate font-display text-[15px] leading-tight font-semibold text-ink">
          {liveClass.title}
        </h1>
        <p className="truncate text-xs text-ink-3">
          {liveClass.instructor}, {liveClass.school}
        </p>
      </div>
      <ClassClock />
      <div className="ml-auto">
        <LeaveClass onLeave={onLeave} className="rounded-sm" />
      </div>
    </header>
  );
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
    <div className="dark flex h-dvh flex-col bg-game text-ink">
      <TopStrip liveClass={liveClass} onLeave={onLeave} />
      <div className="flex min-h-0 flex-1 gap-2 px-2">
        <ClassBoard
          school={school}
          staff={false}
          className="min-h-0 min-w-0 flex-1 rounded-md ring-1 ring-black/70"
          onLabelAt={(at) => setLabelAt(at)}
        >
          <BoardStatus className="absolute top-2 left-2" />
          <ZoomControls className="absolute top-1/2 right-2 -translate-y-1/2" />
          <div className="absolute inset-x-2 bottom-3 flex flex-col items-center gap-2">
            {labelAt ? (
              <LabelForm at={labelAt} onDone={() => setLabelAt(null)} />
            ) : null}
            {driving ? null : <PollCard />}
          </div>
          <DrivePad className="bottom-4" />
          <FloatingReactions />
          <ClassOverlays instructor={liveClass.instructor} />
        </ClassBoard>
        <aside
          aria-label="Instructor and chat"
          className="flex w-[372px] shrink-0 flex-col gap-2"
        >
          <div className="flex shrink-0 gap-2">
            <Minimap className="w-[176px] shrink-0" />
            <div
              className={cn(
                PANEL,
                "flex min-w-0 flex-1 flex-col gap-1.5 overflow-hidden p-1.5",
              )}
            >
              {dataSaver ? (
                <div className="grid aspect-video place-items-center rounded-sm bg-game text-center text-xs text-ink-3">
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
                    "w-full rounded-sm",
                    talking && "ring-2 ring-kenya-green",
                  )}
                />
              )}
              <p className="truncate px-0.5 text-sm text-ink">
                {liveClass.instructor}
                <span className="text-ink-3">
                  {talking ? ", talking" : ", instructor"}
                </span>
              </p>
            </div>
          </div>
          <section
            aria-label="Chat"
            className={cn(PANEL, "flex min-h-0 flex-1 flex-col p-2")}
          >
            <h2 className="mb-2 px-1 font-display text-sm font-semibold text-ink">
              Chat
            </h2>
            <div className="min-h-0 flex-1">
              <Chat staff={false} />
            </div>
          </section>
        </aside>
      </div>
      <CommandConsole staff={false} keys={<LearnerKeys />} idle={standing} />
    </div>
  );
}
