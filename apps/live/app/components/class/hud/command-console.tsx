/**
 * The console under the board, a strategy game's (docs/live/game-ui.md,
 * rules 2 and 8): a portrait of what is picked (or of the tool in hand),
 * its name and a line or two on it, and its orders in a fixed 5 by 3 grid
 * of keys, each order always in its own square. A learner's console adds
 * their own keys at the right.
 */
import {
  BOARD_CARS,
  type BoardCarId,
  CAR_THUMB_SIZE,
} from "@workspace/board-core/cars";
import type { Piece } from "@workspace/live-protocol/board";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  EraserIcon,
  FinishIcon,
  MoveIcon,
  PenIcon,
  PointerIcon,
  RingIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

import { CAR_COLOURS } from "~/lib/class/board-view";
import {
  type Command,
  commandsFor,
  modelOf,
  ORDER_SLOTS,
  type Subject,
  subjectOf,
} from "~/lib/class/commands";
import { useClass, useClassStore } from "~/lib/class/store";

import { PieceIcon } from "../board/piece-icon";
import { ClearMenu, PenOptions, Swatches, Vehicles } from "../tool-dock";
import { CommandKey, KEY_SIZE, Socket } from "./command-key";

const VEHICLE_KINDS = ["car", "flipped-car", "broken-down"];

/** The orders' grid: five keys across, three down. */
const ORDER_GRID = "grid shrink-0 grid-cols-5 grid-rows-3 gap-1";

/** A slot of the frame: a well sunk into the steel round it. */
export const PANEL =
  "rounded-[4px] bg-black/25 shadow-[inset_0_1px_2px_rgb(0_0_0/0.55),0_1px_0_rgb(255_255_255/0.04)]";

/** The frame's steel: the sidebar and the console sit on it. */
export const STEEL =
  "bg-[linear-gradient(to_bottom,#1a1d23,#14161b)] shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]";

/** Four teal corners round the portrait: what the board's brackets are. */
function Corners() {
  const corner = "absolute size-3 border-route-cyan";
  return (
    <span aria-hidden className="pointer-events-none absolute inset-1">
      <span className={cn(corner, "top-0 left-0 border-t-2 border-l-2")} />
      <span className={cn(corner, "top-0 right-0 border-t-2 border-r-2")} />
      <span className={cn(corner, "bottom-0 left-0 border-b-2 border-l-2")} />
      <span className={cn(corner, "right-0 bottom-0 border-r-2 border-b-2")} />
    </span>
  );
}

export function CarPicture({ model }: { model: string }) {
  const car = BOARD_CARS.find((c) => c.id === model) ?? BOARD_CARS[0]!;
  return (
    <img
      src={car.thumb}
      alt=""
      width={CAR_THUMB_SIZE.width}
      height={CAR_THUMB_SIZE.height}
      draggable={false}
      className="w-[88%] object-contain drop-shadow-[0_6px_8px_rgb(0_0_0/0.5)]"
    />
  );
}

function PiecePicture({ piece, big = true }: { piece: Piece; big?: boolean }) {
  if (VEHICLE_KINDS.includes(piece.kind)) {
    return (
      <span
        className={cn(
          "grid place-items-center",
          big ? "w-full" : "w-10",
          piece.kind === "flipped-car" && "rotate-180",
        )}
      >
        <CarPicture model={modelOf(piece)} />
      </span>
    );
  }
  return (
    <PieceIcon
      kind={piece.kind}
      colour={piece.colour}
      className={big ? "size-16" : "size-6"}
    />
  );
}

const TOOL_ICONS = {
  move: MoveIcon,
  pen: PenIcon,
  arrow: ArrowRightIcon,
  circle: RingIcon,
  pointer: PointerIcon,
  erase: EraserIcon,
  finish: FinishIcon,
} as const;

function Portrait({ subject }: { subject: Subject }) {
  const tool = useClass((s) => s.tool);
  const select = useClass((s) => s.select);
  let picture: ReactNode;
  switch (subject.kind) {
    case "piece":
      picture = (
        <>
          <PiecePicture piece={subject.piece} />
          {VEHICLE_KINDS.includes(subject.piece.kind) ? (
            <span
              aria-hidden
              title="Its paint"
              className="absolute bottom-2.5 left-2.5 size-3.5 rounded-full ring-1 ring-white/30"
              style={{
                background:
                  CAR_COLOURS[subject.piece.colour] ?? CAR_COLOURS.blue,
              }}
            />
          ) : null}
        </>
      );
      break;
    case "group":
      picture = (
        <span className="grid grid-cols-3 gap-1 p-2">
          {subject.pieces.slice(0, 9).map((p) => (
            <button
              key={p.id}
              type="button"
              aria-label="Pick just this one"
              title="Pick just this one"
              onClick={() => select(p.id)}
              className="grid size-9 cursor-pointer place-items-center rounded-[3px] bg-white/5 ring-1 ring-white/10 hover:ring-route-cyan"
            >
              <PiecePicture piece={p} big={false} />
            </button>
          ))}
        </span>
      );
      break;
    case "car":
      picture = <CarPicture model="saloon" />;
      break;
    case "finish":
      picture = <Icon icon={FinishIcon} size={44} />;
      break;
    case "board":
      if (tool === "label") {
        picture = <span className="font-display text-4xl font-bold">Aa</span>;
      } else {
        const icon =
          TOOL_ICONS[tool as keyof typeof TOOL_ICONS] ?? TOOL_ICONS.move;
        picture = <Icon icon={icon} size={44} />;
      }
      break;
  }
  return (
    <PortraitFrame picked={subject.kind !== "board"}>{picture}</PortraitFrame>
  );
}

function PortraitFrame({
  picked = false,
  children,
}: {
  picked?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        PANEL,
        "relative grid size-[calc(var(--key)*3+8px)] shrink-0 place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_38%,rgb(255_255_255/0.10),transparent_68%)] text-ink-2",
      )}
    >
      {children}
      {picked ? <Corners /> : null}
    </div>
  );
}

/** A key that opens a menu: the vehicle, the paint, clearing. */
function MenuKey({ command, staff }: { command: Command; staff: boolean }) {
  const store = useClassStore();
  const selected = useClass((s) =>
    s.room.board.pieces.find((p) => p.id === s.selected),
  );
  const key = (
    <CommandKey
      label={command.label}
      icon={command.icon}
      danger={command.danger}
      disabled={command.disabled}
    />
  );
  if (command.menu === "clear") {
    return <ClearMenu staff={staff} trigger={key} side="top" dark />;
  }
  if (!selected) return null;
  const set = (change: { model?: BoardCarId; colour?: string }) =>
    store.getState().send({
      type: "op",
      clientOpId: crypto.randomUUID(),
      op: { type: "piece.set", id: selected.id, ...change },
    });
  return (
    <Popover>
      <PopoverTrigger asChild>
        {command.menu === "paint" ? (
          <CommandKey
            label={command.label}
            icon={command.icon}
            disabled={command.disabled}
            swatch={CAR_COLOURS[selected.colour] ?? CAR_COLOURS.blue}
          />
        ) : (
          key
        )}
      </PopoverTrigger>
      <PopoverContent side="top" className="dark w-80 bg-game p-2 text-ink">
        {command.menu === "vehicle" ? (
          <Vehicles
            value={modelOf(selected)}
            onPick={(model) => set({ model })}
          />
        ) : (
          <Swatches
            value={selected.colour}
            label="Paint it"
            onPick={(colour) => set({ colour })}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

/** What is picked: its name, what it is doing, and its settings. */
function Readout({ subject }: { subject: Subject }) {
  const tool = useClass((s) => s.tool);
  const drawing =
    subject.kind === "board" && ["pen", "arrow", "circle"].includes(tool);
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-1">
      {/* Two lines before it is cut: "Upside-down saloon" whole on a
          narrow console. */}
      <p className="line-clamp-2 font-display text-[17px] leading-tight font-semibold text-balance text-ink">
        {subject.title}
      </p>
      {subject.lines.map((line) => (
        <p
          key={line}
          className="max-w-[46ch] text-[13px] leading-snug text-ink-3"
        >
          {line}
        </p>
      ))}
      {drawing ? (
        <div className="mt-1">
          <PenOptions inline />
        </div>
      ) : null}
    </div>
  );
}

/** The orders for what is picked (or the tools), two rows of keys. */
function Orders({ staff }: { staff: boolean }) {
  const store = useClassStore();
  // Read again whenever what they depend on changes.
  useClass((s) => s.selected);
  useClass((s) => s.group);
  useClass((s) => s.tool);
  useClass((s) => s.room.board.pieces);
  useClass((s) => s.room.board.finish);
  useClass((s) => s.room.control.holder);
  useClass((s) => s.hostDriving);
  useClass((s) => s.made.length);
  const commands = commandsFor(store.getState(), staff);
  if (commands.length === 0) return null;
  // Each order in its own square; one with no square takes the next free.
  const squares: (Command | null)[] = Array.from({ length: 15 }, () => null);
  for (const c of commands) {
    const want = ORDER_SLOTS[c.id];
    if (want !== undefined && !squares[want]) squares[want] = c;
    else {
      const free = squares.findIndex((x) => x === null);
      if (free >= 0) squares[free] = c;
    }
  }
  return (
    <div role="toolbar" aria-label="Orders" className={ORDER_GRID}>
      {squares.map((c, i) =>
        !c ? (
          <Socket key={`socket-${i}`} />
        ) : c.menu ? (
          <MenuKey key={c.id} command={c} staff={staff} />
        ) : (
          <CommandKey
            key={c.id}
            label={c.label}
            icon={c.icon}
            cap={c.cap ?? c.key}
            help={c.help}
            active={c.active}
            danger={c.danger}
            mirrored={c.mirrored}
            disabled={c.disabled}
            onClick={c.run}
          />
        ),
      )}
    </div>
  );
}

/** What the console shows when nothing is picked and no tool is in hand. */
export type Idle = { portrait: ReactNode; title: string; lines: string[] };

export function CommandConsole({
  staff,
  keys,
  idle,
  className,
}: {
  staff: boolean;
  /** A learner's own keys, at the right. */
  keys?: ReactNode;
  /** In place of "The board" when nothing is picked (the learner's state). */
  idle?: Idle;
  className?: string;
}) {
  const store = useClassStore();
  useClass((s) => s.selected);
  useClass((s) => s.group);
  useClass((s) => s.tool);
  useClass((s) => s.piece);
  useClass((s) => s.pieceModel);
  useClass((s) => s.room.board.pieces);
  useClass((s) => s.room.control.holder);
  useClass((s) => s.hostDriving);
  const found = subjectOf(store.getState(), staff);
  const resting =
    idle !== undefined &&
    found.kind === "board" &&
    store.getState().tool === "move";
  const subject: Subject = resting
    ? { kind: "board", title: idle.title, lines: idle.lines }
    : found;
  return (
    <section
      aria-label="Console"
      className={cn(KEY_SIZE, STEEL, "flex items-stretch gap-2 p-2", className)}
    >
      {resting ? (
        <PortraitFrame>{idle.portrait}</PortraitFrame>
      ) : (
        <Portrait subject={subject} />
      )}
      <div className={cn(PANEL, "flex min-w-0 flex-1 items-center px-3")}>
        <Readout subject={subject} />
      </div>
      <Orders staff={staff} />
      {keys ? <div className="flex items-center">{keys}</div> : null}
    </section>
  );
}
