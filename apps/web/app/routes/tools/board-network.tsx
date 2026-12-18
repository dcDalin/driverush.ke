import { blockById } from "@workspace/board-core/blocks";
import {
  BOARD_CHALLENGES,
  isRouteTask,
} from "@workspace/board-core/challenges";
import {
  CAR_COLORS,
  type FullBoardOptions,
  fullBoardSvg,
} from "@workspace/board-core/full-board";
import {
  type Maneuver,
  type NetEdge,
  network,
  planRoute,
  type Route,
  stepPoints,
} from "@workspace/board-core/network";
import { parkedCars } from "@workspace/board-core/parking-layouts";
import {
  challengeRoute,
  demoPlan,
  routeDemoById,
  taskGoalBox,
} from "@workspace/board-core/route-demos";
import { Button } from "@workspace/ui/components/ui/button";
import { Checkbox } from "@workspace/ui/components/ui/checkbox";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/ui/select";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import type { Route as PageRoute } from "./+types/board-network";

export function meta(_: PageRoute.MetaArgs) {
  return [
    { title: "Board lane network · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

type Line = NonNullable<FullBoardOptions["routes"]>[number];

/** What each kind of driving is drawn as when the whole network is shown. */
const LAYERS = [
  {
    id: "lanes",
    label: "Lanes",
    color: "#38bdf8",
    has: ["follow"],
  },
  {
    id: "changes",
    label: "Lane changes",
    color: "#a3e635",
    has: ["lane_change"],
  },
  {
    id: "roundabout",
    label: "Roundabout",
    color: "#60a5fa",
    has: ["hold_lane", "ring", "exit"],
  },
  {
    id: "turns",
    label: "Junction turns",
    color: "#fb923c",
    has: ["turn_left", "turn_right"],
  },
  { id: "uturns", label: "U-turns", color: "#e879f9", has: ["u_turn"] },
  {
    id: "parking",
    label: "Parking, forward",
    color: "#facc15",
    has: ["park_forward", "leave_forward"],
  },
  {
    id: "reverse",
    label: "Parking, in reverse",
    color: "#f87171",
    has: ["park_reverse", "leave_reverse"],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  color: string;
  has: readonly Maneuver[];
}[];

type LayerId = (typeof LAYERS)[number]["id"];

const ROUTE_COLOR = "#fde047";
/** A blocked-road task: the answer, and the way the block has closed. */
const ANSWER_COLOR = "#4ade80";
const CLOSED_COLOR = "#f87171";

const BLOCKED_TASKS = BOARD_CHALLENGES.filter(
  (c) => isRouteTask(c) && c.block !== undefined,
);
const REVERSE_COLOR = "#f87171";
const SHORTCUT_COLOR = "#f472b6";

function layerOf(edge: NetEdge) {
  return LAYERS.find((layer) =>
    (layer.has as readonly Maneuver[]).includes(edge.maneuver),
  );
}

function routeLines(route: Route, active: number | null): Line[] {
  return route.steps.map((step, i) => ({
    points: stepPoints(route, i),
    color: step.gear === "reverse" ? REVERSE_COLOR : ROUTE_COLOR,
    width: active === i ? 1.9 : 1.1,
    opacity: active === null || active === i ? 1 : 0.45,
    dashed: step.gear === "reverse",
    arrow: i === route.steps.length - 1 || active === i,
  }));
}

const selectClass = "font-mono text-[12.5px] normal-case tracking-normal";
/** Radix Select keeps "" for "nothing chosen", so "none" stands in for it. */
const NONE = "none";

export default function BoardNetworkTool() {
  const net = React.useMemo(() => network(), []);
  /** True for a bay the board is dressed with a parked car in just now. */
  const occupied = (id: string) => {
    const node = net.nodes.get(id);
    return Boolean(
      node &&
      parkedCars().some(
        (spot) => Math.hypot(spot.x - node.x, spot.z - node.z) < 1.5,
      ),
    );
  };
  const starts = net.places.filter((p) => p.starts);
  const ends = net.places.filter((p) => p.ends);

  const [shown, setShown] = React.useState<Record<LayerId, boolean>>({
    lanes: true,
    changes: false,
    roundabout: true,
    turns: true,
    uturns: true,
    parking: true,
    reverse: true,
  });
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [active, setActive] = React.useState<number | null>(null);
  const [seen, setSeen] = React.useState<"south" | "east">("south");

  /** A blocked-road task to look at, by its id. It takes over the picture. */
  const [blockedId, setBlockedId] = React.useState("");
  const blockedTask = BLOCKED_TASKS.find((c) => c.id === blockedId);
  const blockedLesson =
    blockedTask && isRouteTask(blockedTask)
      ? routeDemoById(blockedTask.demo)
      : undefined;

  const plan = React.useMemo(
    () =>
      blockedLesson
        ? demoPlan(blockedLesson)
        : from && to
          ? planRoute(from, to)
          : null,
    [blockedLesson, from, to],
  );
  React.useEffect(() => setActive(null), [from, to, blockedId]);

  const svg = React.useMemo(() => {
    const lines: Line[] = [];
    if (blockedTask && plan?.route) {
      if (plan.closed) {
        lines.push({
          points: plan.closed.points,
          color: CLOSED_COLOR,
          width: 0.8,
          dashed: true,
          arrow: true,
        });
      }
      const driven = challengeRoute(blockedTask) ?? plan.route;
      lines.push(
        ...driven.steps.map((_, i) => ({
          points: stepPoints(driven, i),
          color: ANSWER_COLOR,
          width: active === i ? 1.9 : 1.1,
          opacity: active === null || active === i ? 1 : 0.45,
          arrow: i === driven.steps.length - 1 || active === i,
        })),
      );
      const start = driven.points[0]!;
      return fullBoardSvg({
        seen,
        routes: lines,
        box: taskGoalBox(blockedTask) ?? undefined,
        cars: [
          ...blockedTask.otherCars.map((car) => ({
            x: car.x,
            z: car.z,
            heading: car.heading,
            color: CAR_COLORS.red,
            flipped: car.flipped,
          })),
          {
            x: start.x,
            z: start.z,
            heading: driven.headings[0]!,
            color: CAR_COLORS.player,
          },
        ],
      });
    }
    if (plan?.route) {
      if (plan.shortcut) {
        lines.push({
          points: plan.shortcut.points,
          color: SHORTCUT_COLOR,
          width: 0.7,
          dashed: true,
          arrow: true,
        });
      }
      if (plan.blocked) {
        lines.push({
          points: plan.blocked.points,
          color: SHORTCUT_COLOR,
          width: 0.7,
          dashed: true,
          arrow: true,
        });
      }
      lines.push(...routeLines(plan.route, active));
    } else {
      for (const edge of net.edges) {
        const layer = layerOf(edge);
        if (!layer || !shown[layer.id]) continue;
        lines.push({
          points: edge.points,
          color: layer.color,
          width: edge.maneuver === "follow" ? 0.35 : 0.5,
          dashed: !edge.confirmed,
          opacity: edge.maneuver === "follow" ? 0.8 : 1,
          arrow: edge.maneuver !== "follow" && edge.maneuver !== "ring",
        });
      }
    }
    return fullBoardSvg({ seen, routes: lines });
  }, [net, plan, shown, active, seen, blockedTask]);

  /** One line per unconfirmed rule, with how many connections rest on it. */
  const unsure = React.useMemo(() => {
    const groups = new Map<string, { why: string; count: number }>();
    for (const edge of net.edges) {
      if (edge.confirmed) continue;
      const title =
        edge.maneuver === "hold_lane" ||
        edge.maneuver === "ring" ||
        edge.maneuver === "exit"
          ? "Lane 4 going straight on: once right round first, or not"
          : edge.title;
      const group = groups.get(title);
      if (group) group.count += 1;
      else groups.set(title, { why: edge.why, count: 1 });
    }
    return [...groups].sort((a, b) => a[0].localeCompare(b[0]));
  }, [net]);

  const route =
    (blockedTask ? challengeRoute(blockedTask) : null) ?? plan?.route ?? null;

  return (
    <div>
      <header className="border-b border-line pb-5">
        <span className="eyebrow text-ink">Model Town Board · checking</span>
        <h1 className="m-0 mt-3 font-display text-[clamp(28px,4vw,44px)] leading-[0.95] font-semibold tracking-tighter">
          Lane network
        </h1>
        <p className="mt-3 max-w-3xl text-[14.5px] leading-relaxed text-ink-2">
          Every lane and every way from one lane to the next, drawn flat. A
          dashed line rests on a rule a driving school still has to confirm.
          Pick a start and an end to see the route a lesson would teach.{" "}
          {net.nodes.size} points, {net.edges.length} connections.
        </p>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div
          className="rounded-lg border border-line bg-[#101114] [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[88vh] [&>svg]:w-full"
          data-testid="board-network"
          dangerouslySetInnerHTML={{ __html: svg }}
        />

        <div className="flex flex-col gap-6">
          <section
            className="rounded-lg border border-line bg-surface p-4"
            data-testid="blocked-roads"
          >
            <h2 className="m-0 font-display text-[18px] font-bold tracking-tight">
              Blocked roads
            </h2>
            <p className="m-0 mt-2 text-[13.5px] leading-relaxed text-ink-2">
              An upside-down car closes a way. Green is the answer the task
              wants, red dashed is the way it would have gone.
            </p>
            <Select
              value={blockedId || NONE}
              onValueChange={(v) => setBlockedId(v === NONE ? "" : v)}
            >
              <SelectTrigger
                aria-label="Blocked-road task"
                className={cn(selectClass, "mt-3")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {BLOCKED_TASKS.map((task) => (
                  <SelectItem key={task.id} value={task.id}>
                    {task.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {blockedTask && isRouteTask(blockedTask) && (
              <p className="m-0 mt-3 text-[13.5px] leading-relaxed text-ink">
                <span className="font-bold">
                  Closed: {blockById(blockedTask.block ?? "")?.what}.
                </span>{" "}
                {blockedTask.prompt}
              </p>
            )}
          </section>

          <section className="rounded-lg border border-line bg-surface p-4">
            <h2 className="m-0 font-display text-[18px] font-bold tracking-tight">
              Try a route
            </h2>
            <label className="mt-3 block font-mono text-[10.5px] tracking-widest text-ink-3 uppercase">
              From
              <Select
                value={from || NONE}
                onValueChange={(v) => setFrom(v === NONE ? "" : v)}
              >
                <SelectTrigger className={cn(selectClass, "mt-1")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Whole network</SelectItem>
                  {starts.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label.replace(/^From /, "")}
                      {occupied(p.id) ? " (a car is parked here)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="mt-3 block font-mono text-[10.5px] tracking-widest text-ink-3 uppercase">
              To
              <Select
                value={to || NONE}
                onValueChange={(v) => setTo(v === NONE ? "" : v)}
              >
                <SelectTrigger className={cn(selectClass, "mt-1")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Whole network</SelectItem>
                  {ends.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label.replace(/^To /, "")}
                      {occupied(p.id) ? " (a car is parked here)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <div className="mt-3 flex gap-2">
              {(["south", "east"] as const).map((side) => (
                <Button
                  key={side}
                  variant={seen === side ? "ink" : "paper"}
                  size="sm"
                  aria-pressed={seen === side}
                  onClick={() => setSeen(side)}
                >
                  Seen from the {side === "south" ? "bottom" : "right"}
                </Button>
              ))}
            </div>

            {plan && !route && (
              <p className="mt-4 text-[14px] text-ink-2">
                There is no way from there to there.
              </p>
            )}
            {plan && route && (
              <div className="mt-4">
                <p className="m-0 text-[13.5px] leading-relaxed text-ink-2">
                  {Math.round(route.length)} m.{" "}
                  {plan.rule === "shortest" &&
                    "Rule 1: the shortest correct route, avoiding the parking area."}
                  {plan.rule === "longest" &&
                    "Rule 2: the longest correct route. A continuous line blocks the short way from this lane."}
                  {plan.rule === "last_resort" &&
                    "Rule 3: through the parking area, as a last resort. Nothing else gets there."}
                  {plan.blocked &&
                    ` The pink dashed line is the short way from another lane, ${Math.round(route.length - plan.blocked.length)} m shorter, but a continuous line is in the way.`}
                  {plan.rule === "parking" &&
                    "Starts or ends in the parking area, so it has to use it."}
                  {plan.closed &&
                    ` With nothing blocked it would be ${Math.round(plan.closed.length)} m.`}
                  {plan.shortcut &&
                    ` The pink dashed line is ${Math.round(route.length - plan.shortcut.length)} m shorter but cuts through the parking area, so it is the wrong answer.`}
                  {!route.confirmed &&
                    " Part of it rests on a rule still to be confirmed."}
                </p>
                <ol className="m-0 mt-3 list-none p-0">
                  {route.steps.map((step, i) => (
                    <li key={`${step.from}-${step.title}`}>
                      <Item
                        asChild
                        size="sm"
                        className={cn(
                          "min-h-0 rounded-none border-b-line px-2 py-2",
                          active === i && "bg-paper-3",
                        )}
                      >
                        <button
                          type="button"
                          aria-pressed={active === i}
                          onClick={() => setActive(active === i ? null : i)}
                        >
                          <ItemContent>
                            <ItemTitle className="text-[14px] font-bold text-ink">
                              {i + 1}. {step.title}
                              {step.gear === "reverse" && (
                                <span className="ml-2 font-mono text-[10px] tracking-widest text-rush uppercase">
                                  Reverse
                                </span>
                              )}
                              {!step.confirmed && (
                                <span className="ml-2 font-mono text-[10px] tracking-widest text-ink-3 uppercase">
                                  To confirm
                                </span>
                              )}
                            </ItemTitle>
                            <ItemDescription className="mt-0.5 text-[13px] text-ink-2">
                              {step.why}
                            </ItemDescription>
                          </ItemContent>
                        </button>
                      </Item>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          {!plan && (
            <section className="rounded-lg border border-line bg-surface p-4">
              <h2 className="m-0 font-display text-[18px] font-bold tracking-tight">
                Show
              </h2>
              <div className="mt-3 flex flex-col gap-2">
                {LAYERS.map((layer) => (
                  <label
                    key={layer.id}
                    className="flex items-center gap-3 text-[14px] text-ink"
                  >
                    <Checkbox
                      checked={shown[layer.id]}
                      onCheckedChange={(v) =>
                        setShown((s) => ({ ...s, [layer.id]: v === true }))
                      }
                    />
                    <span
                      className="inline-block h-1.5 w-6"
                      style={{ background: layer.color }}
                    />
                    {layer.label}
                  </label>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-lg border border-line bg-surface p-4">
            <h2 className="m-0 font-display text-[18px] font-bold tracking-tight">
              Still to confirm with a driving school
            </h2>
            <ul className="m-0 mt-3 list-none p-0">
              {unsure.map(([title, group]) => (
                <li
                  key={title}
                  className="border-b border-line py-2 text-[13.5px] leading-snug text-ink-2"
                >
                  <span className="font-bold text-ink">{title}</span>{" "}
                  <span className="font-mono text-[11px] text-ink-3">
                    ({group.count})
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
