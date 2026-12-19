import type { Point } from "@workspace/live-protocol/board";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  ChartIcon,
  ChatIcon,
  FocusIcon,
  HandIcon,
  MenuIcon,
  MicIcon,
  MicOffIcon,
  MuteIcon,
  PauseIcon,
  PeopleIcon,
  PlayIcon,
  RecordIcon,
  SettingsIcon,
  StopIcon,
  VideoIcon,
  VideoOffIcon,
} from "@workspace/ui/components/icons/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/ui/alert-dialog";
import { Button } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import { useState } from "react";

import { Control } from "~/components/room/control";
import { useCounts, useUnread } from "~/lib/class/hooks";
import { useClassSchool } from "~/lib/class/school";
import { useClass } from "~/lib/class/store";
import { useMediaQuery } from "~/lib/class/use-media-query";
import { useRoomAlerts } from "~/lib/class/use-room-alerts";
import type { LiveClass } from "~/lib/classes";

import { ClassBoard } from "../board/class-board";
import { BoardStatus, ZoomControls } from "../board-hud";
import { ClassHeader } from "../class-header";
import { DrivePad } from "../drive-pad";
import { FloatingReactions } from "../reactions";
import { LabelForm, SelectedPieceBar, ToolDock, ToolHint } from "../tool-dock";
import { SidePanel } from "./side-panel";
import { StageStrip } from "./stage-strip";

/**
 * The instructor's screen (docs/live/classroom.md, The host's screen): the
 * board in the middle with the tools at its side, the room beside it (a
 * sheet on narrow screens), the controls along the bottom. Before "Start
 * class" the room is open and learners wait.
 */
export function HostScreen({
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
  const wide = useMediaQuery("(min-width: 1024px)");
  const sheetOpen = useClass((s) => s.sheetOpen);
  const setSheetOpen = useClass((s) => s.setSheetOpen);
  const status = useClass((s) => s.room.status);
  const counts = useCounts();
  const send = useClass((s) => s.send);
  const [labelAt, setLabelAt] = useState<Point | null>(null);
  useRoomAlerts(true);

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <ClassHeader
        title={liveClass.title}
        subtitle={`${liveClass.school} · 2.5 h left this week`}
        action={<EndClass onEnd={onEnd} started={status === "live"} />}
      />

      <div className="flex min-h-0 flex-1 lg:gap-3 lg:p-3">
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 p-1.5 sm:gap-2 sm:p-2 lg:p-0">
          <ClassBoard
            school={school}
            staff
            className="min-h-0 w-full flex-1"
            onLabelAt={(at) => setLabelAt(at)}
          >
            <ToolDock
              staff
              className="absolute top-2 left-2 max-md:max-w-[calc(100%-4rem)] max-md:overflow-x-auto max-md:[scrollbar-width:none]"
            />
            <BoardStatus className="absolute top-14 left-2 md:top-2 md:left-16" />
            <ZoomControls className="absolute top-1/2 right-2 hidden -translate-y-1/2 sm:flex" />
            <div className="absolute inset-x-2 bottom-3 flex flex-col items-center gap-2">
              {labelAt ? (
                <LabelForm at={labelAt} onDone={() => setLabelAt(null)} />
              ) : (
                <>
                  <SelectedPieceBar staff />
                  <ToolHint />
                </>
              )}
            </div>
            <DrivePad className="bottom-16" />
            <FloatingReactions />
            {status === "waiting" ? (
              // A bar along the top of the board, not a box over it: the
              // instructor sets the board up underneath while learners wait.
              <div className="absolute inset-x-2 top-16 z-10 mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-surface/95 py-2.5 pr-2.5 pl-4 shadow-lg ring-1 ring-line backdrop-blur md:top-2 md:left-16">
                <p className="min-w-0 flex-1 text-sm text-ink-2">
                  <span className="font-semibold text-ink">
                    {counts.learners} waiting.
                  </span>{" "}
                  Set the board up; they see it when you start.
                </p>
                <Button
                  variant="rush"
                  className="shrink-0 rounded-full"
                  onClick={() => send({ type: "class.start" })}
                >
                  Start class
                </Button>
              </div>
            ) : null}
          </ClassBoard>
          {wide ? null : (
            <StageStrip
              stream={stream}
              name={name}
              compact
              className="rounded-2xl bg-surface p-2 ring-1 ring-line-soft"
            />
          )}
        </main>

        {wide ? (
          <aside
            className="flex w-[380px] shrink-0 flex-col gap-3 rounded-2xl border border-line-soft bg-surface p-3"
            aria-label="The room"
          >
            <SidePanel top={<StageStrip stream={stream} name={name} />} />
          </aside>
        ) : null}
      </div>

      <HostBar stream={stream} wide={wide} />

      {wide ? null : (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="right"
            className="flex w-full max-w-md flex-col gap-0 p-0 sm:max-w-md"
          >
            <SheetHeader>
              <SheetTitle>The room</SheetTitle>
              <SheetDescription className="sr-only">
                People, hands, the wheel, chat, polls and the board.
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 p-4">
              <SidePanel top={<StageStrip stream={stream} name={name} />} />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

function EndClass({ onEnd, started }: { onEnd: () => void; started: boolean }) {
  const send = useClass((s) => s.send);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {started ? (
          <Button variant="rush" className="shrink-0 rounded-full max-sm:px-4">
            End class
          </Button>
        ) : (
          <Button variant="quiet" size="sm" className="shrink-0">
            Leave
          </Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {started ? "End the class for everyone?" : "Leave the room?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {started
              ? "Everyone leaves and sees the class's summary. The recording, if one was made, is kept."
              : "The class has not started. Learners keep waiting until it does or its time passes."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (started) send({ type: "class.end" });
              else onEnd();
            }}
          >
            {started ? "End class" : "Leave"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The controls along the bottom: microphone and camera, the wheel, the
 * board's pause and slow motion, "Look here", a poll, recording, and on
 * narrow screens the room's tabs. A phone keeps the six it needs most and
 * puts the rest under More.
 */
function HostBar({
  stream,
  wide,
}: {
  stream: MediaStream | null;
  wide: boolean;
}) {
  const me = useClass((s) => s.room.people[s.me]);
  const camOn = useClass((s) => s.camOn);
  const setCamOn = useClass((s) => s.setCamOn);
  const holder = useClass((s) => s.room.control.holder);
  const hostDriving = useClass((s) => s.hostDriving);
  const world = useClass((s) => s.room.board.world);
  const talking = useClass(
    (s) =>
      Object.values(s.room.people).filter((p) => p.mic && p.role === "learner")
        .length,
  );
  const recording = useClass((s) => s.room.recording);
  const status = useClass((s) => s.room.status);
  const send = useClass((s) => s.send);
  const openPanel = useClass((s) => s.openPanel);
  const requestView = useClass((s) => s.requestView);
  const setHostDriving = useClass((s) => s.setHostDriving);
  const counts = useCounts();
  const unread = useUnread();
  const pollOpen = useClass((s) => s.room.poll?.state === "open");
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
    <footer
      className="flex items-center justify-around gap-0.5 border-t border-line-soft bg-surface px-1 py-1.5 sm:justify-center sm:gap-1 sm:px-3"
      aria-label="Class controls"
    >
      <Control
        icon={me?.mic ? MicIcon : MicOffIcon}
        label={me?.mic ? "Mute" : "Unmute"}
        active={!me?.mic}
        onClick={() => send({ type: "mic", on: !me?.mic })}
      />
      <Control
        icon={camOn ? VideoIcon : VideoOffIcon}
        label={!hasCamera ? "No camera" : camOn ? "Stop video" : "Start video"}
        active={hasCamera && !camOn}
        disabled={!hasCamera}
        onClick={() => setCamOn(!camOn)}
        className="max-sm:hidden"
      />
      <span
        className="mx-1 h-8 w-px shrink-0 bg-line max-sm:hidden"
        aria-hidden
      />
      {holder ? (
        <Control
          icon={StopIcon}
          label="Brake"
          danger
          onClick={() => send({ type: "control.take" })}
        />
      ) : (
        <Control
          icon={CarIcon}
          label={hostDriving ? "Driving" : "Drive"}
          active={hostDriving}
          disabled={status !== "live"}
          onClick={() => setHostDriving(!hostDriving)}
        />
      )}
      <Control
        icon={world.paused ? PlayIcon : PauseIcon}
        label={world.paused ? "Play" : "Pause"}
        active={world.paused}
        onClick={() => setWorld({ paused: !world.paused })}
        className="max-lg:hidden"
      />
      <Control
        icon={SettingsIcon}
        label={`Speed ${speedSaid}`}
        active={world.timeScale !== 1}
        onClick={() => setWorld({ timeScale: nextSpeed })}
        className="max-lg:hidden"
      />
      <Control
        icon={FocusIcon}
        label="Look here"
        onClick={() => requestView({ kind: "focus" })}
      />
      <Control
        icon={ChartIcon}
        label={pollOpen ? "Poll open" : "Poll"}
        active={pollOpen}
        onClick={() => openPanel("poll")}
        className="max-lg:hidden"
      />
      <Control
        icon={RecordIcon}
        label={recording ? "Recording" : "Record"}
        active={recording}
        onClick={() => send({ type: "recording", on: !recording })}
        className="max-lg:hidden"
      />
      {wide ? null : (
        <>
          <span
            className="mx-1 h-8 w-px shrink-0 bg-line max-sm:hidden"
            aria-hidden
          />
          {/* A phone: one button for the room; a tablet: its main tabs. */}
          <Control
            icon={PeopleIcon}
            label="Room"
            count={counts.hands + counts.queue}
            onClick={() =>
              openPanel(
                counts.hands ? "hands" : counts.queue ? "queue" : "people",
              )
            }
            className="sm:hidden"
          />
          <Control
            icon={PeopleIcon}
            label="People"
            onClick={() => openPanel("people")}
            className="max-sm:hidden"
          />
          <Control
            icon={HandIcon}
            label="Hands"
            count={counts.hands}
            onClick={() => openPanel("hands")}
            className="max-sm:hidden"
          />
          <Control
            icon={CarIcon}
            label="Wheel"
            count={counts.queue}
            onClick={() => openPanel("queue")}
            className="max-sm:hidden"
          />
          <Control
            icon={ChatIcon}
            label="Chat"
            count={unread}
            onClick={() => openPanel("chat")}
          />
        </>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Control icon={MenuIcon} label="More" className="lg:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-56">
          <DropdownMenuItem
            disabled={!hasCamera}
            onSelect={() => setCamOn(!camOn)}
          >
            <Icon icon={camOn ? VideoOffIcon : VideoIcon} />
            {!hasCamera
              ? "No camera found"
              : camOn
                ? "Turn the camera off"
                : "Turn the camera on"}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={talking === 0}
            onSelect={() => send({ type: "mute", userId: "all" })}
          >
            <Icon icon={MuteIcon} />
            {talking > 0
              ? `Mute every learner (${talking})`
              : "Nobody else is talking"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => setWorld({ paused: !world.paused })}
          >
            <Icon icon={world.paused ? PlayIcon : PauseIcon} />
            {world.paused ? "Play the board" : "Pause the board"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setWorld({ timeScale: nextSpeed })}>
            <Icon icon={SettingsIcon} />
            {nextSpeed === 1
              ? "Back to full speed"
              : `Slow the board to ${nextSpeed === 0.5 ? "½×" : "¼×"}`}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openPanel("poll")}>
            <Icon icon={ChartIcon} />
            {pollOpen ? "The poll" : "Ask a poll"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => send({ type: "recording", on: !recording })}
          >
            <Icon icon={RecordIcon} />
            {recording ? "Stop recording" : "Record the class"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openPanel("board")}>
            <Icon icon={SettingsIcon} />
            The referee and rules
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </footer>
  );
}
