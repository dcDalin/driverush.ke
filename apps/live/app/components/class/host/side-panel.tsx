import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/ui/tabs";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

import { useCounts, useUnread } from "~/lib/class/hooks";
import { type PanelTab, useClass } from "~/lib/class/store";

import { Chat } from "../chat";
import { BoardPanel } from "./board-panel";
import { DrivePanel } from "./drive-panel";
import { HandsPanel, PeoplePanel } from "./people-panel";
import { PollPanel } from "./poll-panel";

/** A tab's count, as a small pill. */
function Count({ n, loud = false }: { n: number; loud?: boolean }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "ml-1 min-w-4 rounded-full px-1 text-[10px] leading-4 font-bold tabular-nums",
        loud ? "bg-rush text-primary-foreground" : "bg-paper-3 text-ink-2",
      )}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

/**
 * Running the room, one tab at a time: people, hands, the wheel, chat,
 * polls and the board's settings. Beside the board on a wide screen, in a
 * sheet on a narrow one.
 */
export function SidePanel({ top }: { top?: ReactNode }) {
  const panel = useClass((s) => s.panel);
  const setPanel = useClass((s) => s.setPanel);
  const counts = useCounts();
  const unread = useUnread();
  const pollOpen = useClass((s) => s.room.poll?.state === "open");

  const tabs: { value: PanelTab; label: string; badge: ReactNode }[] = [
    { value: "people", label: "People", badge: <Count n={counts.learners} /> },
    { value: "hands", label: "Hands", badge: <Count n={counts.hands} loud /> },
    { value: "queue", label: "Wheel", badge: <Count n={counts.queue} loud /> },
    { value: "chat", label: "Chat", badge: <Count n={unread} loud /> },
    {
      value: "poll",
      label: "Poll",
      badge: pollOpen ? (
        <span className="ml-1 size-2 rounded-full bg-kenya-green" />
      ) : null,
    },
    { value: "board", label: "Board", badge: null },
  ];

  return (
    <Tabs
      value={panel}
      onValueChange={(value) => setPanel(value as PanelTab)}
      className="flex h-full min-h-0 flex-col gap-3"
    >
      {top}
      <TabsList className="grid h-auto w-full grid-cols-3 gap-0.5">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} className="px-1 text-xs">
            {t.label}
            {t.badge}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="people" className="min-h-0 flex-1">
        <PeoplePanel />
      </TabsContent>
      <TabsContent value="hands" className="min-h-0 flex-1">
        <HandsPanel />
      </TabsContent>
      <TabsContent value="queue" className="min-h-0 flex-1">
        <DrivePanel />
      </TabsContent>
      <TabsContent value="chat" className="min-h-0 flex-1">
        <Chat staff />
      </TabsContent>
      <TabsContent value="poll" className="min-h-0 flex-1">
        <PollPanel />
      </TabsContent>
      <TabsContent value="board" className="min-h-0 flex-1">
        <BoardPanel />
      </TabsContent>
    </Tabs>
  );
}
