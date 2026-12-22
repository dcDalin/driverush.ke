/**
 * What can be done now, as a strategy game's command card lists it: the
 * board's tools when nothing is picked, a piece's orders when one is, the
 * group's when several are, the school car's and the finish's. The
 * instructor's console draws these; the keyboard runs the same list
 * (`use-board-keys.ts`), so a button and its key never disagree.
 */
import type { BoardCarId } from "@workspace/board-core/cars";
import type { Op, Piece, PieceKind } from "@workspace/live-protocol/board";
import { pieceSize } from "@workspace/live-protocol/footprint";
import {
  ArrowRightIcon,
  CarIcon,
  CloseIcon,
  DeleteIcon,
  EraserIcon,
  type IconDef,
  LockIcon,
  MoveIcon,
  PenIcon,
  PointerIcon,
  RefreshIcon,
  RingIcon,
  RoadIcon,
  RotateIcon,
  UndoIcon,
  WarningIcon,
} from "@workspace/ui/components/icons/icons";

import {
  FINISH,
  headingAt,
  parkedCar,
  pieceName,
  SCHOOL_CAR,
} from "./board-view";
import { type ClassStore, mayBuild, mayUse, type Tool } from "./store";

/** A quarter of a right angle per press: a piece turns in eight steps. */
export const TURN = Math.PI / 12;

export type Command = {
  id: string;
  label: string;
  /** One line on what it does, for its hover card. */
  help: string;
  /** An icon, or a few letters where no icon says it. */
  icon: IconDef | string;
  /** The key that runs it (`KeyboardEvent.key`, letters lower case). */
  key?: string;
  /** How the key is shown on its cap, where that differs. */
  cap?: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  /** One that rotates: its icon is mirrored to turn the other way. */
  mirrored?: boolean;
  run?: () => void;
  /** One the console opens a menu for, instead of running. */
  menu?: "vehicle" | "paint" | "clear";
};

/** What the console shows in its portrait and beside it. */
export type Subject =
  | { kind: "board"; title: string; lines: string[] }
  | { kind: "piece"; title: string; lines: string[]; piece: Piece }
  | { kind: "group"; title: string; lines: string[]; pieces: Piece[] }
  | { kind: "car"; title: string; lines: string[] }
  | { kind: "finish"; title: string; lines: string[] };

const VEHICLES: readonly PieceKind[] = ["car", "flipped-car", "broken-down"];

const send = (s: ClassStore, op: Op) =>
  s.send({ type: "op", clientOpId: crypto.randomUUID(), op });

/** Nobody is driving the school car: the instructor may place it. */
const idle = (s: ClassStore) =>
  s.room.control.holder === null && !s.hostDriving;

function metres(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1)} m`;
}

const TOOL_WORDS: Partial<Record<Tool, string>> = {
  move: "Drag pieces to move them. Build has new ones.",
  pen: "Draw on the board. Everyone sees it.",
  arrow: "Draw the way to go: the line ends in an arrowhead.",
  circle: "Drag out from the middle of what to circle.",
  pointer: "Hold on the board: everyone sees where you point.",
  label: "Click where the label goes. Drag a label to move it.",
  erase: "Click or drag over what should go.",
};

/** What is picked, and what it says about itself. */
export function subjectOf(s: ClassStore, staff: boolean): Subject {
  const pieces = s.room.board.pieces;
  const canBoard = mayBuild(staff, s.room.people[s.me]?.perms);
  if (s.group.length) {
    const picked = pieces.filter((p) => s.group.includes(p.id));
    if (picked.length > 1) {
      const locked = picked.filter((p) => p.locked).length;
      return {
        kind: "group",
        title: `${picked.length} picked`,
        lines: [
          locked ? `${locked} locked in place` : "Right-click to send them",
        ],
        pieces: picked,
      };
    }
  }
  if (staff && s.selected === SCHOOL_CAR && idle(s)) {
    return {
      kind: "car",
      title: "School car",
      lines: ["The next drive starts here.", "Drag it, or right-click a lane."],
    };
  }
  if (staff && s.selected === FINISH && s.room.board.finish) {
    return {
      kind: "finish",
      title: "Finish",
      lines: ["A car crossing it tells the class.", "Drag it to move it."],
    };
  }
  const piece = s.selected ? pieces.find((p) => p.id === s.selected) : null;
  if (piece) {
    const name = pieceName(piece.kind, piece.model);
    const length = pieceSize(piece).length;
    return {
      kind: "piece",
      title: name,
      lines: [
        !canBoard
          ? `${metres(length)} long, as on a real road`
          : piece.locked
            ? "Locked in place"
            : "Drag it, or right-click to send it",
        !canBoard
          ? "The instructor moves the pieces"
          : VEHICLES.includes(piece.kind)
            ? "Solid: the car stops at it"
            : "",
      ].filter(Boolean),
      piece,
    };
  }
  const tool = s.tool;
  return {
    kind: "board",
    title: TOOL_NAMES[tool],
    lines: [
      tool === "move" && !canBoard
        ? "Drag to look round the board. Click a piece to see what it is."
        : tool === "move"
          ? "Drag pieces to move them. Build has new ones."
          : (TOOL_WORDS[tool] ?? ""),
    ],
  };
}

function toolCommand(
  s: ClassStore,
  tool: Tool,
  label: string,
  icon: IconDef | string,
  key: string,
): Command {
  return {
    id: `tool:${tool}`,
    label,
    help: TOOL_WORDS[tool] ?? label,
    icon,
    key,
    active: s.tool === tool,
    run: () => s.setTool(tool),
  };
}

/** The board's tools, for when nothing is picked. */
function toolCommands(s: ClassStore, staff: boolean): Command[] {
  const perms = s.room.people[s.me]?.perms;
  const may = (tool: Tool) => mayUse(tool, staff, perms);
  const canBoard = mayBuild(staff, perms);
  const list: Command[] = [toolCommand(s, "move", "Move", MoveIcon, "v")];
  if (may("pen")) {
    list.push(
      toolCommand(s, "pen", "Draw", PenIcon, "p"),
      toolCommand(s, "arrow", "Arrow", ArrowRightIcon, "r"),
      toolCommand(s, "circle", "Circle", RingIcon, "o"),
    );
  }
  if (may("label")) list.push(toolCommand(s, "label", "Label", "Aa", "t"));
  if (may("pointer")) {
    list.push(toolCommand(s, "pointer", "Point", PointerIcon, "l"));
  }
  const marks = staff || may("pen") || may("label") || canBoard;
  // A learner who may only look has no tools: the console shows none.
  if (!marks) return list.length > 1 ? list : [];
  list.push(toolCommand(s, "erase", "Rub out", EraserIcon, "e"));
  list.push({
    id: "undo",
    label: "Undo",
    help: "Take back the last thing you did on the board.",
    icon: UndoIcon,
    cap: "⌘Z",
    disabled: s.made.length === 0,
    run: () => s.undo(),
  });
  if (canBoard) {
    list.push({
      id: "clear",
      label: "Clear",
      help: "Take drawings, pieces or everything off the board.",
      icon: DeleteIcon,
      danger: true,
      menu: "clear",
    });
  }
  return list;
}

function turned(piece: Piece, by: number): Op {
  return {
    type: "piece.move",
    id: piece.id,
    pose: { ...piece.pose, heading: piece.pose.heading + by },
  };
}

/**
 * The orders for what is picked, or the tools when nothing is; with
 * something picked, Let go (Esc) as well, in the grid's bottom left.
 */
export function commandsFor(s: ClassStore, staff: boolean): Command[] {
  const list = ordersFor(s, staff);
  if (list.length === 0 || subjectOf(s, staff).kind === "board") return list;
  return [
    ...list,
    {
      id: "release",
      label: "Let go",
      help: "Stop picking it. A click on the board does the same.",
      icon: CloseIcon,
      key: "Escape",
      cap: "Esc",
      run: () => s.select(null),
    },
  ];
}

/**
 * Where each order sits in the console's 5 by 3 grid, the same whatever
 * is picked (docs/live/game-ui.md, rule 8): turning top left, the board's
 * tools along the top, Undo and Let go bottom left, taking away bottom
 * right.
 */
export const ORDER_SLOTS: Record<string, number> = {
  move: 0,
  pen: 1,
  arrow: 2,
  circle: 3,
  label: 4,
  pointer: 5,
  erase: 6,
  "turn-left": 0,
  "turn-right": 1,
  flip: 2,
  "line-up": 2,
  hazards: 3,
  lock: 4,
  vehicle: 5,
  paint: 6,
  undo: 10,
  release: 10,
  remove: 14,
  clear: 14,
};

/** What the tool in hand is called, as the console's title. */
const TOOL_NAMES: Record<Tool, string> = {
  move: "Move",
  pen: "Draw",
  arrow: "Arrow",
  circle: "Circle",
  pointer: "Point",
  label: "Label",
  erase: "Rub out",
};

function ordersFor(s: ClassStore, staff: boolean): Command[] {
  const subject = subjectOf(s, staff);
  const canBoard = mayBuild(staff, s.room.people[s.me]?.perms);

  switch (subject.kind) {
    case "board":
      return toolCommands(s, staff);

    case "car": {
      const car = parkedCar(s.room);
      const place = (heading: number) =>
        send(s, { type: "start.set", pose: { ...car, heading } });
      return [
        {
          id: "turn-left",
          label: "Turn left",
          help: "Turn the car where it starts.",
          icon: RotateIcon,
          mirrored: true,
          key: "[",
          run: () => place(car.heading - TURN),
        },
        {
          id: "turn-right",
          label: "Turn right",
          help: "Turn the car where it starts.",
          icon: RotateIcon,
          key: "]",
          run: () => place(car.heading + TURN),
        },
        {
          id: "line-up",
          label: "Line up",
          help: "Face the car along the lane it stands in.",
          icon: RoadIcon,
          key: "g",
          run: () => place(headingAt(car.x, car.z)),
        },
      ];
    }

    case "finish":
      return [
        {
          id: "remove",
          label: "Take off",
          help: "Take the finish off the board.",
          icon: DeleteIcon,
          key: "Delete",
          cap: "Del",
          danger: true,
          run: () => {
            send(s, { type: "finish.set", point: null });
            s.select(null);
          },
        },
      ];

    case "group": {
      if (!canBoard) return [];
      const free = subject.pieces.filter((p) => !p.locked);
      const allLocked = free.length === 0;
      const each = (make: (p: Piece) => Op | null) => {
        for (const p of subject.pieces) {
          const op = make(p);
          if (op) send(s, op);
        }
      };
      const list: Command[] = [
        {
          id: "turn-left",
          label: "Turn left",
          help: "Turn each one where it stands.",
          icon: RotateIcon,
          mirrored: true,
          key: "[",
          disabled: allLocked,
          run: () => each((p) => (p.locked ? null : turned(p, -TURN))),
        },
        {
          id: "turn-right",
          label: "Turn right",
          help: "Turn each one where it stands.",
          icon: RotateIcon,
          key: "]",
          disabled: allLocked,
          run: () => each((p) => (p.locked ? null : turned(p, TURN))),
        },
      ];
      if (staff) {
        list.push({
          id: "lock",
          label: allLocked ? "Unlock" : "Lock",
          help: allLocked
            ? "Let them be moved again."
            : "Fix them in place: nobody moves them, and a car never shoves them.",
          icon: LockIcon,
          key: "k",
          active: allLocked,
          run: () =>
            each((p) => ({ type: "piece.lock", id: p.id, locked: !allLocked })),
        });
      }
      list.push({
        id: "remove",
        label: "Take off",
        help: "Take them off the board.",
        icon: DeleteIcon,
        key: "Delete",
        cap: "Del",
        danger: true,
        run: () => {
          each((p) =>
            p.locked && !staff ? null : { type: "piece.remove", id: p.id },
          );
          s.select(null);
        },
      });
      return list;
    }

    case "piece": {
      if (!canBoard) return [];
      const piece = subject.piece;
      const fixed = piece.locked && !staff;
      const vehicle = VEHICLES.includes(piece.kind);
      const become = (kind: PieceKind) =>
        send(s, {
          type: "piece.set",
          id: piece.id,
          kind: piece.kind === kind ? "car" : kind,
        });
      const list: Command[] = [
        {
          id: "turn-left",
          label: "Turn left",
          help: "Turn it where it stands.",
          icon: RotateIcon,
          mirrored: true,
          key: "[",
          disabled: piece.locked,
          run: () => send(s, turned(piece, -TURN)),
        },
        {
          id: "turn-right",
          label: "Turn right",
          help: "Turn it where it stands.",
          icon: RotateIcon,
          key: "]",
          disabled: piece.locked,
          run: () => send(s, turned(piece, TURN)),
        },
      ];
      if (vehicle) {
        const flipped = piece.kind === "flipped-car";
        const broken = piece.kind === "broken-down";
        list.push(
          {
            id: "flip",
            label: flipped ? "Upright" : "Roll over",
            help: flipped
              ? "Put it back on its wheels."
              : "Turn it upside down to block its lane. It stands fast when hit; a driver may go round it, over a continuous line.",
            icon: RefreshIcon,
            key: "f",
            active: flipped,
            disabled: fixed,
            run: () => become("flipped-car"),
          },
          {
            id: "hazards",
            label: broken ? "Fixed" : "Broken",
            help: broken
              ? "Hazards off: it is an ordinary car again."
              : "Broken down, hazards flashing.",
            icon: WarningIcon,
            key: "h",
            active: broken,
            disabled: fixed,
            run: () => become("broken-down"),
          },
          {
            id: "vehicle",
            label: "Vehicle",
            help: "Make it another vehicle: each is its real size.",
            icon: CarIcon,
            disabled: fixed,
            menu: "vehicle",
          },
          {
            id: "paint",
            label: "Paint",
            help: "Choose its colour.",
            icon: CarIcon,
            disabled: fixed,
            menu: "paint",
          },
        );
      }
      if (staff) {
        list.push({
          id: "lock",
          label: piece.locked ? "Unlock" : "Lock",
          help: piece.locked
            ? "Let it be moved again."
            : "Fix it in place: nobody moves it, and a car never shoves it.",
          icon: LockIcon,
          key: "k",
          active: piece.locked,
          run: () =>
            send(s, {
              type: "piece.lock",
              id: piece.id,
              locked: !piece.locked,
            }),
        });
      }
      list.push({
        id: "remove",
        label: "Take off",
        help: "Take it off the board.",
        icon: DeleteIcon,
        key: "Delete",
        cap: "Del",
        danger: true,
        disabled: fixed,
        run: () => {
          send(s, { type: "piece.remove", id: piece.id });
          s.select(null);
        },
      });
      return list;
    }
  }
}

/** The vehicle a piece is, for its portrait. */
export function modelOf(piece: Piece): BoardCarId {
  return piece.model ?? "saloon";
}
