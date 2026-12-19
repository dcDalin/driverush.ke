import type { Point } from "@workspace/live-protocol/board";
import { learners, queuePlace } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  ChatIcon,
  HandIcon,
  MenuIcon,
  MicIcon,
  MicOffIcon,
  MuteIcon,
  PeopleIcon,
  RecordIcon,
  SoundIcon,
  StarIcon,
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
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import { useMemo, useState } from "react";

import { Control } from "~/components/room/control";
import { VideoTile } from "~/components/room/video-tile";
import { useUnread } from "~/lib/class/hooks";
import { useClass, useDriving } from "~/lib/class/store";
import { useMediaQuery } from "~/lib/class/use-media-query";
import type { LiveClass } from "~/lib/classes";

import { ClassBoard } from "../board/class-board";
import { BoardStatus, FollowSwitch, ZoomControls } from "../board-hud";
import { Chat } from "../chat";
import { ClassClock } from "../class-clock";
import { DrivePad } from "../drive-pad";
import { FloatingReactions, ReactionPicker } from "../reactions";
import { LabelForm, SelectedPieceBar, ToolDock } from "../tool-dock";
import { PollCard } from "./poll-card";

/** Room for the side column: a tablet upright and up, and not a phone on its side. */
const SIDE = "(min-width: 768px) and (min-height: 540px)";

/**
 * The learner's screen (docs/live/classroom.md, The learner's screen): the
 * board fills it, the instructor is a small video, a poll comes up over
 * the board, and the bar below raises a hand, asks to drive, chats and
 * reacts. On a tablet or a computer the instructor and the chat sit beside
 * the board.
 */
export function LearnerScreen({
  liveClass,
  onLeave,
}: {
  liveClass: LiveClass;
  onLeave: () => void;
}) {
  const side = useMediaQuery(SIDE);
  const status = useClass((s) => s.room.status);
  const dataSaver = useClass((s) => s.dataSaver);
  const recording = useClass((s) => s.room.recording);
  const people = useClass((s) => s.room.people);
  const sheetOpen = useClass((s) => s.sheetOpen);
  const setSheetOpen = useClass((s) => s.setSheetOpen);
  const instructorTalking = useClass((s) =>
    Object.values(s.room.people).some((p) => p.role === "host" && p.mic),
  );
  const driving = useDriving();
  const [labelAt, setLabelAt] = useState<Point | null>(null);
  const count = useMemo(() => learners(people).length, [people]);

  const instructor = dataSaver ? null : (
    <VideoTile
      stream={null}
      name={liveClass.instructor}
      mirrored={false}
      className={instructorTalking ? "ring-2 ring-kenya-green" : undefined}
    />
  );

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="flex items-center gap-2 border-b border-line-soft px-3 py-1.5 sm:px-4 sm:py-2">
        <ClassClock />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">
            {liveClass.title}
          </p>
          <p className="truncate text-xs text-ink-3">
            {liveClass.instructor} · {liveClass.school}
          </p>
        </div>
        {recording ? (
          <Icon
            icon={RecordIcon}
            size={16}
            className="animate-pulse text-rush"
            aria-label="This class is recorded"
          />
        ) : null}
        <span
          className="flex items-center gap-1 text-xs text-ink-3"
          aria-label={`${count} learners`}
        >
          <Icon icon={PeopleIcon} size={16} />
          {count}
        </span>
        <LeaveClass onLeave={onLeave} />
      </header>

      <div className="flex min-h-0 flex-1 md:gap-3 md:p-3">
        <main className="relative min-h-0 min-w-0 flex-1 p-1.5 md:p-0">
          <ClassBoard
            staff={false}
            className="size-full"
            onLabelAt={(at) => setLabelAt(at)}
          >
            <div className="absolute top-2 left-2 flex max-w-[calc(100%-8.5rem)] flex-col items-start gap-1.5 md:max-w-[calc(100%-1rem)]">
              <BoardStatus />
              <ToolDock
                staff={false}
                className="pointer-events-auto max-md:flex-row"
              />
            </div>
            {side ? null : instructor ? (
              <div className="absolute top-2 right-2 w-28 sm:w-40">
                {instructor}
              </div>
            ) : null}
            {driving ? null : (
              <FollowSwitch className="absolute bottom-3 left-1/2 -translate-x-1/2" />
            )}
            <ZoomControls className="absolute top-1/2 right-2 hidden -translate-y-1/2 md:flex" />
            <div className="absolute inset-x-2 bottom-16 flex flex-col items-center gap-2">
              {labelAt ? (
                <LabelForm at={labelAt} onDone={() => setLabelAt(null)} />
              ) : (
                <SelectedPieceBar staff={false} />
              )}
              {driving ? null : <PollCard />}
            </div>
            <DrivePad />
            <FloatingReactions />
            {status === "waiting" ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/30 p-4">
                <div className="flex max-w-xs flex-col items-center gap-2 rounded-3xl bg-surface p-5 text-center shadow-xl">
                  <span className="relative flex size-3">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-rush opacity-60" />
                    <span className="relative inline-flex size-3 rounded-full bg-rush" />
                  </span>
                  <p className="font-display text-lg font-semibold text-ink">
                    {liveClass.instructor} is getting the board ready
                  </p>
                  <p className="text-sm text-ink-3">
                    The class starts in a moment. Look round the board while you
                    wait.
                  </p>
                </div>
              </div>
            ) : null}
            {status === "ended" ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/40 p-4">
                <p className="rounded-2xl bg-surface p-5 font-display text-lg font-semibold text-ink shadow-xl">
                  The class has ended
                </p>
              </div>
            ) : null}
          </ClassBoard>
        </main>

        {side ? (
          <aside
            className="flex w-[300px] shrink-0 flex-col gap-3 lg:w-[360px]"
            aria-label="Instructor and chat"
          >
            {instructor}
            <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-line-soft bg-surface p-3">
              <h2 className="mb-2 font-display text-sm font-semibold text-ink">
                Chat
              </h2>
              <div className="min-h-0 flex-1">
                <Chat staff={false} />
              </div>
            </div>
          </aside>
        ) : null}
      </div>

      <LearnerBar side={side} />

      {side ? null : (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="bottom" className="flex h-[70dvh] flex-col p-0">
            <SheetHeader className="pb-0">
              <SheetTitle>Chat</SheetTitle>
              <SheetDescription className="sr-only">
                Messages to the whole class.
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 p-4 pt-2">
              <Chat staff={false} />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

function LeaveClass({ onLeave }: { onLeave: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="quiet" size="sm" className="shrink-0">
          Leave
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave the class?</AlertDialogTitle>
          <AlertDialogDescription>
            You can come back in while it runs. If you were in line to drive,
            you lose your place.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction onClick={onLeave}>Leave</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The learner's controls: a hand, asking to drive (and the place in line),
 * the chat, a reaction, the microphone once allowed, and the sound.
 */
function LearnerBar({ side }: { side: boolean }) {
  const me = useClass((s) => s.room.people[s.me]);
  const place = useClass((s) => queuePlace(s.room.people, s.me));
  const holder = useClass((s) => s.room.control.holder);
  const myId = useClass((s) => s.me);
  const live = useClass((s) => s.room.status === "live");
  const sound = useClass((s) => s.sound);
  const dataSaver = useClass((s) => s.dataSaver);
  const send = useClass((s) => s.send);
  const setSound = useClass((s) => s.setSound);
  const setDataSaver = useClass((s) => s.setDataSaver);
  const setSheetOpen = useClass((s) => s.setSheetOpen);
  const unread = useUnread();
  const driving = holder === myId;
  const hand = Boolean(me?.hand);

  return (
    <footer
      className="flex items-center justify-around gap-0.5 border-t border-line-soft bg-surface px-1 py-1.5 sm:justify-center sm:gap-1"
      aria-label="Class controls"
    >
      <Control
        icon={HandIcon}
        label={hand ? "Hand up" : "Hand"}
        active={hand}
        disabled={!live}
        onClick={() => send({ type: hand ? "hand.lower" : "hand.raise" })}
      />
      {driving ? (
        <Control
          icon={CarIcon}
          label="Driving"
          active
          onClick={() => send({ type: "control.release" })}
        />
      ) : place !== null ? (
        <Control
          icon={CarIcon}
          label={place === 1 ? "Next up" : `No. ${place} in line`}
          active
          onClick={() => send({ type: "control.cancel" })}
          aria-label={`Number ${place} in line to drive. Tap to leave the line.`}
        />
      ) : (
        <Control
          icon={CarIcon}
          label="Ask to drive"
          disabled={!live}
          onClick={() => send({ type: "control.ask" })}
        />
      )}
      {me?.perms.speak ? (
        <Control
          icon={me.mic ? MicIcon : MicOffIcon}
          label={me.mic ? "Mic on" : "Mic off"}
          active={me.mic}
          onClick={() => send({ type: "mic", on: !me.mic })}
        />
      ) : null}
      {side ? null : (
        <Control
          icon={ChatIcon}
          label="Chat"
          count={unread}
          onClick={() => setSheetOpen(true)}
        />
      )}
      <ReactionPicker>
        <Control icon={StarIcon} label="React" />
      </ReactionPicker>
      <Control
        icon={sound ? SoundIcon : MuteIcon}
        label={sound ? "Sound" : "Muted"}
        active={!sound}
        onClick={() => setSound(!sound)}
        className="max-sm:hidden"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Control icon={MenuIcon} label="More" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-60">
          <DropdownMenuCheckboxItem
            checked={!sound}
            onCheckedChange={(muted) => setSound(!muted)}
          >
            <Icon icon={MuteIcon} />
            Mute the class
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={dataSaver}
            onCheckedChange={setDataSaver}
          >
            <Icon icon={dataSaver ? VideoOffIcon : VideoIcon} />
            Save data (no video)
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          {hand ? (
            <DropdownMenuItem onSelect={() => send({ type: "hand.lower" })}>
              <Icon icon={HandIcon} />
              Lower my hand
            </DropdownMenuItem>
          ) : null}
          {place !== null ? (
            <DropdownMenuItem onSelect={() => send({ type: "control.cancel" })}>
              <Icon icon={CarIcon} />
              Leave the line to drive
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </footer>
  );
}
