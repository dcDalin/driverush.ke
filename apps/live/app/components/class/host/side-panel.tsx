import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  ChartIcon,
  ChatIcon,
  HandIcon,
  type IconDef,
  PeopleIcon,
  PlusIcon,
  SettingsIcon,
} from "@workspace/ui/components/icons/icons";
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

/** A tab's count, at the corner of its icon. */
function Count({ n, loud = false }: { n: number; loud?: boolean }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "absolute -top-2 left-[calc(50%+2px)] min-w-5 rounded-full px-1 text-xs leading-5 font-bold tabular-nums",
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
export function SidePanel({
  top,
  build,
  buildTab,
  dense = false,
  grouped = false,
}: {
  top?: ReactNode;
  /** The instructor's console: a first tab of things to put down. */
  build?: ReactNode;
  /** The first tab's word and icon, "Build" unless given. */
  buildTab?: { label: string; icon: IconDef };
  /** The game frame's tighter, squarer tabs. */
  dense?: boolean;
  /**
   * People, hands and the wheel as one tab, Room, with its own switch:
   * for a narrow column (the game frame, the phone's sheet).
   */
  grouped?: boolean;
}) {
  const panel = useClass((s) => s.panel);
  const setPanel = useClass((s) => s.setPanel);
  const counts = useCounts();
  const unread = useUnread();
  const pollOpen = useClass((s) => s.room.poll?.state === "open");

  const tabs: {
    value: PanelTab;
    label: string;
    icon: IconDef;
    badge: ReactNode;
  }[] = [
    ...(build
      ? [
          {
            value: "build" as const,
            label: buildTab?.label ?? "Build",
            icon: buildTab?.icon ?? PlusIcon,
            badge: null,
          },
        ]
      : []),
    {
      value: "people",
      label: "People",
      icon: PeopleIcon,
      badge: null,
    },
    {
      value: "hands",
      label: "Hands",
      icon: HandIcon,
      badge: <Count n={counts.hands} loud />,
    },
    {
      value: "queue",
      label: "Wheel",
      icon: CarIcon,
      badge: <Count n={counts.queue} loud />,
    },
    {
      value: "chat",
      label: "Chat",
      icon: ChatIcon,
      badge: <Count n={unread} loud />,
    },
    {
      value: "poll",
      label: "Poll",
      icon: ChartIcon,
      badge: pollOpen ? (
        <span className="absolute -top-0.5 left-[calc(50%+6px)] size-2 rounded-full bg-kenya-green" />
      ) : null,
    },
    { value: "board", label: "Rules", icon: SettingsIcon, badge: null },
  ];

  // The game frame's narrow column: the room's three lists (the wheel's
  // line, hands, everyone) are one tab, Room, with its own switch.
  const ROOM: PanelTab[] = ["queue", "hands", "people"];
  const inRoom = ROOM.includes(panel);
  const together = dense || grouped;
  const shownTabs = together
    ? tabs
        .filter((t) => t.value !== "hands" && t.value !== "queue")
        .map((t) =>
          t.value === "people"
            ? {
                ...t,
                label: "Room",
                badge: <Count n={counts.hands + counts.queue} loud />,
              }
            : t,
        )
    : tabs;
  const value = together && inRoom ? "people" : panel;

  return (
    <Tabs
      value={value}
      onValueChange={(next) =>
        setPanel(
          together && next === "people" && !inRoom
            ? // Room opens on what asks for an answer first.
              counts.queue
              ? "queue"
              : counts.hands
                ? "hands"
                : "people"
            : (next as PanelTab),
        )
      }
      className="flex h-full min-h-0 flex-col gap-3"
    >
      {top}
      {/* One row: a tab is an icon over its word, its count at the icon's
          corner, the chosen one standing inside the track with room round
          it on every side. */}
      <TabsList
        className={cn(
          "grid h-auto w-full shrink-0 gap-1 p-1",
          dense ? "rounded-md bg-game" : "rounded-2xl",
        )}
        style={{
          gridTemplateColumns: `repeat(${shownTabs.length}, minmax(0, 1fr))`,
        }}
      >
        {shownTabs.map((t) => (
          <TabsTrigger
            key={t.value}
            value={t.value}
            className={cn(
              "relative min-h-12 flex-col gap-0.5 px-0 py-1.5",
              dense
                ? "rounded-sm text-[11px] data-[state=active]:bg-paper-3 data-[state=active]:text-route-cyan"
                : "rounded-xl text-xs",
            )}
          >
            <span className="relative">
              <Icon icon={t.icon} size={18} />
            </span>
            {t.label}
            {t.badge}
          </TabsTrigger>
        ))}
      </TabsList>
      {build ? (
        <TabsContent value="build" className="min-h-0 flex-1">
          {build}
        </TabsContent>
      ) : null}
      <TabsContent value="people" className="min-h-0 flex-1">
        {together ? (
          <div className="flex h-full min-h-0 flex-col gap-2">
            <div
              role="radiogroup"
              aria-label="Room"
              className={cn(
                "grid shrink-0 grid-cols-3 gap-1",
                dense
                  ? "rounded-[4px] bg-black/30 p-0.5"
                  : "rounded-full bg-paper-2 p-1",
              )}
            >
              {(
                [
                  ["queue", "The wheel", counts.queue],
                  ["hands", "Hands", counts.hands],
                  ["people", "Everyone", counts.learners],
                ] as const
              ).map(([v, word, n]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={panel === v}
                  onClick={() => setPanel(v)}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1 text-xs font-semibold whitespace-nowrap",
                    dense ? "h-7 rounded-[3px]" : "h-9 rounded-full",
                    panel === v
                      ? dense
                        ? "bg-white/10 text-ink"
                        : "bg-surface text-ink shadow-[0_2px_0_0_var(--color-paper-lip)]"
                      : "text-ink-3 hover:text-ink",
                  )}
                >
                  {word}
                  <span
                    className={cn(
                      "tabular-nums",
                      v !== "people" && n > 0 ? "text-amber" : "text-ink-4",
                    )}
                  >
                    {n}
                  </span>
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1">
              {panel === "queue" ? (
                <DrivePanel />
              ) : panel === "hands" ? (
                <HandsPanel />
              ) : (
                <PeoplePanel />
              )}
            </div>
          </div>
        ) : (
          <PeoplePanel />
        )}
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
