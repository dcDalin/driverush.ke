import { ALL_RULES, type RuleSet } from "@workspace/board-core/rules";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  ChartIcon,
  FinishIcon,
  HandIcon,
  LiveIcon,
  MicIcon,
  MicOffIcon,
  PenIcon,
  PointerIcon,
  RecordIcon,
  RefreshIcon,
  ScreenIcon,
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
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/ui/tabs";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { useState } from "react";

import { BoardStage } from "~/components/board-stage";
import { clockLabel, type LiveClass } from "~/lib/classes";
import {
  type ChatLine,
  giveWheel,
  lowerAll,
  type Person,
  sampleChat,
  samplePeople,
} from "~/lib/room";

import { ChatPanel } from "./chat-panel";
import { Control } from "./control";
import { RulesPanel } from "./rules-panel";
import { VideoTile } from "./video-tile";

const PIECES = [
  { value: "car", label: "Car" },
  { value: "flipped", label: "Flipped car" },
  { value: "broken", label: "Broken-down" },
  { value: "cone", label: "Cone" },
  { value: "pedestrian", label: "Pedestrian" },
];

/**
 * The host's screen (docs/live/classroom.md): the board with the pieces
 * palette and their camera, the people, hands, the queue to drive and the
 * chat beside it, the controls below. Before "Start class" the room is open
 * but the class has not begun; learners wait.
 */
export function HostRoom({
  liveClass,
  name,
  stream,
  started,
  seconds,
  onStart,
  onEnd,
}: {
  liveClass: LiveClass;
  name: string;
  stream: MediaStream | null;
  started: boolean;
  seconds: number;
  onStart: () => void;
  onEnd: (summary: { drivers: string[] }) => void;
}) {
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(Boolean(stream));
  const [tool, setTool] = useState<string>("");
  const [piece, setPiece] = useState("car");
  const [recording, setRecording] = useState(false);
  const [people, setPeople] = useState<Person[]>(samplePeople);
  const [chat, setChat] = useState<ChatLine[]>(sampleChat);
  const [driver, setDriver] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<string[]>([]);
  const [rules, setRules] = useState<RuleSet>(ALL_RULES);
  const hands = people.filter((p) => p.hand);
  const queue = people.filter((p) => p.asksToDrive);
  const driverName = people.find((p) => p.id === driver)?.name;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line-soft px-4 py-2">
        <h1 className="truncate font-display font-semibold text-ink">
          {liveClass.title}
        </h1>
        {started ? (
          <Badge variant="rush">
            <Icon icon={LiveIcon} />
            LIVE {clockLabel(seconds)}
          </Badge>
        ) : (
          <Badge variant="amber">Not started</Badge>
        )}
        <span className="text-sm text-ink-3">{people.length} learners</span>
        {recording ? (
          <Badge variant="outline">
            <Icon icon={RecordIcon} className="text-rush" />
            Recording
          </Badge>
        ) : null}
        <span className="ml-auto text-sm text-ink-3">2.5 h left this week</span>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_340px]">
        <section className="relative min-h-[320px] p-3" aria-label="The board">
          <BoardStage
            className="size-full"
            caption={driverName ? `${driverName} is driving` : "Sample board"}
            rules={rules}
          >
            <div className="absolute top-3 right-3 w-44 sm:w-56">
              <VideoTile stream={camera ? stream : null} name={name} you />
            </div>
            <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-xl bg-paper/95 p-2 shadow">
              <span className="px-1 text-xs font-medium text-ink-3">Place</span>
              <ToggleGroup
                type="single"
                value={piece}
                onValueChange={(value) => value && setPiece(value)}
                aria-label="Pieces"
              >
                {PIECES.map((p) => (
                  <ToggleGroupItem
                    key={p.value}
                    value={p.value}
                    className="text-xs"
                  >
                    {p.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {!started ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/40">
                <div className="flex max-w-sm flex-col items-center gap-3 rounded-2xl bg-paper p-6 text-center shadow-lg">
                  <p className="font-display text-lg font-semibold text-ink">
                    The room is open
                  </p>
                  <p className="text-sm text-ink-3">
                    Set the board up. {people.length} learners are waiting; they
                    see the class when you start it.
                  </p>
                  <Button
                    variant="rush"
                    className="rounded-full"
                    onClick={onStart}
                  >
                    Start class
                  </Button>
                </div>
              </div>
            ) : null}
          </BoardStage>
        </section>

        <aside
          className="flex min-h-0 flex-col border-l border-line-soft p-3"
          aria-label="The class"
        >
          <Tabs defaultValue="people" className="flex min-h-0 flex-1 flex-col">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="people" className="px-1 text-xs">
                People
              </TabsTrigger>
              <TabsTrigger value="hands" className="px-1 text-xs">
                Hands ({hands.length})
              </TabsTrigger>
              <TabsTrigger value="queue" className="px-1 text-xs">
                Queue ({queue.length})
              </TabsTrigger>
              <TabsTrigger value="chat" className="px-1 text-xs">
                Chat
              </TabsTrigger>
              <TabsTrigger value="rules" className="px-1 text-xs">
                Rules
              </TabsTrigger>
            </TabsList>
            <TabsContent value="people" className="min-h-0 overflow-y-auto">
              <ul className="flex flex-col">
                {people.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between py-1.5 text-sm"
                  >
                    <span>{p.name}</span>
                    {p.hand ? (
                      <Icon icon={HandIcon} size={16} className="text-amber" />
                    ) : null}
                  </li>
                ))}
              </ul>
            </TabsContent>
            <TabsContent value="hands" className="flex flex-col gap-2">
              {hands.length === 0 ? (
                <p className="text-sm text-ink-3">No hands up.</p>
              ) : (
                <>
                  {hands.map((p) => (
                    <p key={p.id} className="flex items-center gap-2 text-sm">
                      <Icon icon={HandIcon} size={16} className="text-amber" />
                      {p.name}
                    </p>
                  ))}
                  <Button
                    variant="paper"
                    size="sm"
                    onClick={() => setPeople(lowerAll)}
                  >
                    Lower all hands
                  </Button>
                </>
              )}
            </TabsContent>
            <TabsContent value="queue" className="flex flex-col gap-2">
              {queue.length === 0 ? (
                <p className="text-sm text-ink-3">Nobody has asked to drive.</p>
              ) : (
                queue.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>{p.name} asks to drive</span>
                    <Button
                      size="sm"
                      variant="green"
                      disabled={!started}
                      onClick={() => {
                        const next = giveWheel(people, p.id);
                        setPeople(next.people);
                        setDriver(next.driver);
                        setDrivers((all) => [...all, p.name]);
                      }}
                    >
                      Give the wheel
                    </Button>
                  </div>
                ))
              )}
            </TabsContent>
            <TabsContent value="chat" className="min-h-0 flex-1">
              <ChatPanel
                lines={chat}
                onSend={(text) =>
                  setChat((lines) => [
                    ...lines,
                    { id: `m${lines.length}`, from: name, text, mine: true },
                  ])
                }
              />
            </TabsContent>
            <TabsContent value="rules" className="min-h-0 overflow-y-auto">
              <RulesPanel rules={rules} onChange={setRules} />
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <footer
        className="flex flex-wrap items-center gap-1 border-t border-line-soft px-3 py-2"
        aria-label="Controls"
      >
        <Control
          icon={mic ? MicIcon : MicOffIcon}
          label={mic ? "Mute" : "Unmute"}
          active={!mic}
          onClick={() => setMic(!mic)}
        />
        <Control
          icon={camera ? VideoIcon : VideoOffIcon}
          label={camera ? "Camera" : "No camera"}
          active={!camera}
          disabled={!stream}
          onClick={() => setCamera(!camera)}
        />
        <Control icon={ScreenIcon} label="Share" disabled />
        <span className="mx-1 h-8 w-px bg-line" />
        <Control
          icon={PenIcon}
          label="Draw"
          active={tool === "draw"}
          onClick={() => setTool(tool === "draw" ? "" : "draw")}
        />
        <Control
          icon={PointerIcon}
          label="Point"
          active={tool === "point"}
          onClick={() => setTool(tool === "point" ? "" : "point")}
        />
        <Control
          icon={FinishIcon}
          label="Start, end"
          active={tool === "route"}
          onClick={() => setTool(tool === "route" ? "" : "route")}
        />
        <span className="mx-1 h-8 w-px bg-line" />
        <Control
          icon={CarIcon}
          label={driver ? "Take back" : "Drive"}
          active={driver !== null}
          disabled={!started}
          onClick={() => setDriver(driver ? null : "host")}
        />
        <Control
          icon={StopIcon}
          label="Brake"
          danger
          disabled={!driver}
          onClick={() => setDriver(null)}
        />
        <Control icon={RefreshIcon} label="Replay" disabled={!started} />
        <Control icon={ChartIcon} label="Poll" disabled={!started} />
        <Control
          icon={RecordIcon}
          label={recording ? "Stop rec" : "Record"}
          active={recording}
          disabled={!started}
          onClick={() => setRecording(!recording)}
        />
        <div className="ml-auto">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="rush" className="rounded-full">
                {started ? "End class" : "Close the room"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {started ? "End the class for everyone?" : "Close the room?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {started
                    ? "Everyone sees a short summary, and the minutes come off your school's hours for the week."
                    : "Nobody has seen the class yet. You can open the room again until the class's time is over."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep going</AlertDialogCancel>
                <AlertDialogAction onClick={() => onEnd({ drivers })}>
                  {started ? "End class" : "Close the room"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </footer>
    </div>
  );
}
