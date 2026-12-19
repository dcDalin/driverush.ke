/**
 * The instructor's console along the bottom of the screen, a strategy
 * game's: on the left a portrait of what is picked (or of the tool in
 * hand), its name and what it is doing, then its orders as keys with
 * their letters, and at the right the class's own controls.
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
  DragIcon,
  EraserIcon,
  FinishIcon,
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
  type Subject,
  subjectOf,
} from "~/lib/class/commands";
import { useClass, useClassStore } from "~/lib/class/store";

import { PieceIcon } from "../board/piece-icon";
import { ClearMenu, PenOptions, Swatches, Vehicles } from "../tool-dock";
import { CommandKey } from "./command-key";

const VEHICLE_KINDS = ["car", "flipped-car", "broken-down"];

/** Keys in two rows, as many columns as they need. */
export const KEY_GRID =
  "grid shrink-0 auto-cols-[64px] grid-flow-col grid-rows-2 gap-1.5";

/** The console's panels: dark steel with a lit top edge. */
export const PANEL =
  "rounded-md bg-surface shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_0_0_1px_rgb(0_0_0/0.5)]";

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
  move: DragIcon,
  pen: PenIcon,
  arrow: ArrowRightIcon,
  circle: RingIcon,
  pointer: PointerIcon,
  erase: EraserIcon,
  finish: FinishIcon,
} as const;

function Portrait({ subject }: { subject: Subject }) {
  const tool = useClass((s) => s.tool);
  const piece = useClass((s) => s.piece);
  const pieceColour = useClass((s) => s.pieceColour);
  const pieceModel = useClass((s) => s.pieceModel);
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
            <span key={p.id} className="grid size-8 place-items-center">
              <PiecePicture piece={p} big={false} />
            </span>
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
      if (tool === "piece") {
        picture = VEHICLE_KINDS.includes(piece) ? (
          <CarPicture model={pieceModel} />
        ) : (
          <PieceIcon kind={piece} colour={pieceColour} className="size-16" />
        );
      } else if (tool === "label") {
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
        "relative grid size-[128px] shrink-0 place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,rgb(255_255_255/0.07),transparent_70%)] text-ink-2",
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
  const pieceColour = useClass((s) => s.pieceColour);
  const setPieceColour = useClass((s) => s.setPieceColour);
  const piece = useClass((s) => s.piece);
  const drawing =
    subject.kind === "board" && ["pen", "arrow", "circle"].includes(tool);
  const placingCar =
    subject.kind === "board" &&
    tool === "piece" &&
    VEHICLE_KINDS.includes(piece);
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-1">
      <p className="truncate font-display text-lg leading-tight font-semibold text-ink">
        {subject.title}
      </p>
      {subject.lines.map((line) => (
        <p key={line} className="text-sm leading-snug text-ink-3">
          {line}
        </p>
      ))}
      {drawing ? (
        <div className="mt-1">
          <PenOptions inline />
        </div>
      ) : null}
      {placingCar ? (
        <div className="mt-1">
          <Swatches
            value={pieceColour}
            label="Car colour"
            onPick={setPieceColour}
          />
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
  return (
    <div role="toolbar" aria-label="Orders" className={KEY_GRID}>
      {commands.map((c) =>
        c.menu ? (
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
  /** The class's own keys, at the right. */
  keys: ReactNode;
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
      className={cn("flex items-stretch gap-2 bg-game p-2", className)}
    >
      {resting ? (
        <PortraitFrame>{idle.portrait}</PortraitFrame>
      ) : (
        <Portrait subject={subject} />
      )}
      <div className={cn(PANEL, "flex min-w-0 flex-1 items-center gap-3 p-2")}>
        <Readout subject={subject} />
        <Orders staff={staff} />
      </div>
      <div className={cn(PANEL, "flex items-center p-2")}>{keys}</div>
    </section>
  );
}
