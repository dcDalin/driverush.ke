import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  ChatIcon,
  HandIcon,
  LiveIcon,
  MuteIcon,
  SoundIcon,
  VideoIcon,
  VideoOffIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import { useState } from "react";
import { Link } from "react-router";

import { BoardStage } from "~/components/board-stage";
import { clockLabel, type LiveClass } from "~/lib/classes";
import { type ChatLine, sampleChat } from "~/lib/room";

import { ChatPanel } from "./chat-panel";
import { Control } from "./control";
import { VideoTile } from "./video-tile";

/**
 * The learner's screen (docs/live/classroom.md): the board fills it, the
 * instructor is a small video box (hidden on data saver), and the bar below
 * raises a hand, asks to drive, opens the chat and turns the sound off.
 */
export function LearnerRoom({
  liveClass,
  name,
  seconds,
  dataSaver: startsSaving,
  onLeave,
}: {
  liveClass: LiveClass;
  name: string;
  seconds: number;
  dataSaver: boolean;
  onLeave: () => void;
}) {
  const [hand, setHand] = useState(false);
  const [asked, setAsked] = useState(false);
  const [sound, setSound] = useState(true);
  const [dataSaver, setDataSaver] = useState(startsSaving);
  const [chatOpen, setChatOpen] = useState(false);
  const [chat, setChat] = useState<ChatLine[]>(sampleChat);

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
        <Badge variant="rush">
          <Icon icon={LiveIcon} />
          LIVE {clockLabel(seconds)}
        </Badge>
        <span className="truncate text-sm font-medium text-ink">
          {liveClass.instructor} · {liveClass.title}
        </span>
      </header>

      <section className="relative min-h-0 flex-1 p-2" aria-label="The board">
        <BoardStage className="size-full" caption="Following the instructor">
          {dataSaver ? null : (
            <div className="absolute top-3 right-3 w-32 sm:w-48">
              <VideoTile
                stream={null}
                name={liveClass.instructor}
                mirrored={false}
              />
            </div>
          )}
          {asked ? (
            <p className="absolute right-3 bottom-3 left-3 rounded-xl bg-paper/95 p-3 text-center text-sm text-ink shadow">
              You asked to drive. {liveClass.instructor} will give you the wheel
              when it is your turn.
            </p>
          ) : null}
        </BoardStage>
      </section>

      <footer
        className="flex flex-wrap items-center justify-center gap-1 border-t border-line-soft px-2 py-2"
        aria-label="Controls"
      >
        <Control
          icon={HandIcon}
          label={hand ? "Lower hand" : "Hand"}
          active={hand}
          onClick={() => setHand(!hand)}
        />
        <Control
          icon={CarIcon}
          label={asked ? "Asked" : "Ask to drive"}
          active={asked}
          onClick={() => setAsked(!asked)}
        />
        <Control
          icon={ChatIcon}
          label="Chat"
          onClick={() => setChatOpen(true)}
        />
        <Control
          icon={sound ? SoundIcon : MuteIcon}
          label={sound ? "Sound on" : "Sound off"}
          active={!sound}
          onClick={() => setSound(!sound)}
        />
        <Control
          icon={dataSaver ? VideoOffIcon : VideoIcon}
          label={dataSaver ? "Data saver" : "Video"}
          active={dataSaver}
          onClick={() => setDataSaver(!dataSaver)}
        />
        <Button variant="quiet" className="ml-2 rounded-full" onClick={onLeave}>
          Leave
        </Button>
      </footer>

      <Sheet open={chatOpen} onOpenChange={setChatOpen}>
        <SheetContent side="right" className="flex flex-col">
          <SheetHeader>
            <SheetTitle>Chat</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 px-4 pb-4">
            <ChatPanel
              lines={chat}
              onSend={(text) =>
                setChat((lines) => [
                  ...lines,
                  { id: `m${lines.length}`, from: name, text, mine: true },
                ])
              }
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** After the class: how long, who drove, and the way back. */
export function ClassSummary({
  liveClass,
  seconds,
  drivers,
  left,
}: {
  liveClass: LiveClass;
  seconds: number;
  drivers: string[];
  left: boolean;
}) {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-5 px-4 py-16 text-center">
      <p className="text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">
        {left ? "You left the class" : "Class ended"}
      </p>
      <h1 className="font-headline text-4xl tracking-tight text-ink">
        {liveClass.title}
      </h1>
      <dl className="grid w-full grid-cols-2 gap-3">
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="text-xs text-ink-3">
            {left ? "You were in" : "It ran"}
          </dt>
          <dd className="font-display text-2xl font-semibold text-ink">
            {clockLabel(seconds)}
          </dd>
        </div>
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="text-xs text-ink-3">Drove</dt>
          <dd className="font-display text-2xl font-semibold text-ink">
            {drivers.length}
          </dd>
        </div>
      </dl>
      {drivers.length > 0 ? (
        <p className="text-sm text-ink-3">Drivers: {drivers.join(", ")}</p>
      ) : null}
      <Button asChild variant="rush" className="rounded-full">
        <Link to="/">Back to my classes</Link>
      </Button>
    </main>
  );
}
