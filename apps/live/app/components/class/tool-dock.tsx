import {
  BOARD_CARS,
  type BoardCarId,
  CAR_THUMB_SIZE,
} from "@workspace/board-core/cars";
import {
  INK_COLOURS,
  type Op,
  PIECE_KINDS,
  type PieceKind,
  type Point,
} from "@workspace/live-protocol/board";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CarIcon,
  CheckIcon,
  CloseIcon,
  DeleteIcon,
  DragIcon,
  EraserIcon,
  FinishIcon,
  LockIcon,
  PenIcon,
  PinIcon,
  PlusIcon,
  PointerIcon,
  RefreshIcon,
  RingIcon,
  RoadIcon,
  RotateIcon,
  UndoIcon,
  WarningIcon,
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
} from "@workspace/ui/components/ui/alert-dialog";
import { Button, buttonVariants } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import { Input } from "@workspace/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { cn } from "@workspace/ui/lib/utils";
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  CAR_COLOURS,
  FINISH,
  headingAt,
  INK,
  parkedCar,
  PIECE_WORDS,
  pieceName,
  SCHOOL_CAR,
} from "~/lib/class/board-view";
import { mayUse, type PenWidth, type Tool, useClass } from "~/lib/class/store";
import { keyOf } from "~/lib/class/use-board-keys";

import { DragPiece, PieceIcon } from "./board/piece-icon";

/** Cars a piece can be, and the colours a car is painted (not "plain"). */
const VEHICLES: readonly PieceKind[] = ["car", "flipped-car", "broken-down"];
const PAINTS = Object.keys(CAR_COLOURS).filter((c) => c !== "plain");
const COLOUR_WORDS: Record<string, string> = {
  blue: "Blue",
  amber: "Yellow",
  green: "Green",
  white: "White",
  black: "Black",
};

const newOp = (op: Op) => ({
  type: "op" as const,
  clientOpId: crypto.randomUUID(),
  op,
});

function titled(label: string, tool?: Tool) {
  const key = tool ? keyOf(tool) : null;
  return key ? `${label} (${key})` : label;
}

function ToolButton({
  tool,
  label,
  icon,
  children,
}: {
  tool: Tool;
  label: string;
  /** An icon, or a few letters where no icon says it. */
  icon: typeof PenIcon | string;
  children?: ReactNode;
}) {
  const active = useClass((s) => s.tool === tool);
  const setTool = useClass((s) => s.setTool);
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={active}
      title={titled(label, tool)}
      onClick={() => setTool(tool)}
      className={cn(
        "relative size-10 shrink-0 rounded-xl",
        active ? "bg-ink text-paper hover:bg-ink" : "text-ink-2",
      )}
    >
      {typeof icon === "string" ? (
        <span className="font-display text-base font-bold">{icon}</span>
      ) : (
        <Icon icon={icon} size={20} />
      )}
      {children}
    </Button>
  );
}

/**
 * The vehicles a car can be, as their pictures: the board's own models,
 * each true to its size on the board. In the menu each can be dragged onto
 * the board as it is (`drag`).
 */
export function Vehicles({
  value,
  onPick,
  drag = false,
}: {
  value: BoardCarId;
  onPick: (model: BoardCarId) => void;
  drag?: boolean;
}) {
  return (
    <div
      className="grid grid-cols-4 gap-1"
      role="radiogroup"
      aria-label="Vehicle"
    >
      {BOARD_CARS.map((car) => {
        const tile = (
          <>
            <img
              src={car.thumb}
              alt=""
              width={CAR_THUMB_SIZE.width}
              height={CAR_THUMB_SIZE.height}
              draggable={false}
              className="aspect-[320/166] w-full object-contain"
            />
            {car.label}
          </>
        );
        const look = cn(
          "flex flex-col items-center gap-0.5 rounded-xl p-1 text-center text-xs leading-tight text-ink-2 hover:bg-paper-2",
          value === car.id && "bg-paper-2 text-ink ring-2 ring-ink",
        );
        return drag ? (
          <DragPiece
            key={car.id}
            item={{ kind: "car", model: car.id }}
            onClick={() => onPick(car.id)}
            className={cn(look, "touch-none")}
            role="radio"
            checked={value === car.id}
          >
            {tile}
          </DragPiece>
        ) : (
          <button
            key={car.id}
            type="button"
            role="radio"
            aria-checked={value === car.id}
            onClick={() => onPick(car.id)}
            className={look}
          >
            {tile}
          </button>
        );
      })}
    </div>
  );
}

export function Swatches({
  value,
  onPick,
  label,
}: {
  value: string;
  onPick: (colour: string) => void;
  label: string;
}) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label={label}>
      {PAINTS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={COLOUR_WORDS[c] ?? c}
          title={COLOUR_WORDS[c] ?? c}
          onClick={() => onPick(c)}
          className={cn(
            "size-6 rounded-full ring-offset-2 ring-offset-surface",
            value === c ? "ring-2 ring-ink" : "ring-1 ring-line",
          )}
          style={{ background: CAR_COLOURS[c] }}
        />
      ))}
    </div>
  );
}

const WIDTHS: { width: PenWidth; label: string; dot: string }[] = [
  { width: 1, label: "Thin", dot: "size-1.5" },
  { width: 2, label: "Medium", dot: "size-2.5" },
  { width: 3, label: "Thick", dot: "size-3.5" },
];

/** Colour and size for the pen, the arrow and the circle. */
export function PenOptions({ inline = false }: { inline?: boolean }) {
  const ink = useClass((s) => s.ink);
  const width = useClass((s) => s.width);
  const setInk = useClass((s) => s.setInk);
  const setWidth = useClass((s) => s.setWidth);
  return (
    // A row on a phone, part of the dock; beside the dock on a bigger screen.
    <div
      className={
        inline
          ? "flex items-center gap-1"
          : "flex items-center gap-1 border-line p-1 max-md:border-l md:absolute md:top-0 md:left-full md:ml-2 md:rounded-2xl md:bg-surface/95 md:p-1.5 md:shadow-lg md:backdrop-blur"
      }
    >
      <div className="flex gap-1" role="radiogroup" aria-label="Colour">
        {INK_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={ink === c}
            aria-label={INK[c].label}
            title={INK[c].label}
            onClick={() => setInk(c)}
            className={cn(
              "size-6 shrink-0 rounded-full ring-offset-2 ring-offset-surface",
              ink === c ? "ring-2 ring-ink" : "ring-1 ring-line",
            )}
            style={{ background: INK[c].css }}
          />
        ))}
      </div>
      <div
        className="ml-1 flex gap-0.5 border-l border-line pl-1"
        role="radiogroup"
        aria-label="Pen size"
      >
        {WIDTHS.map((w) => (
          <button
            key={w.width}
            type="button"
            role="radio"
            aria-checked={width === w.width}
            aria-label={w.label}
            title={w.label}
            onClick={() => setWidth(w.width)}
            className={cn(
              "grid size-7 shrink-0 place-items-center rounded-xl",
              width === w.width && "bg-paper-2 ring-1 ring-ink",
            )}
          >
            <span
              className={cn("rounded-full", w.dot)}
              style={{ background: INK[ink].css }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Put something on the board: a piece (and a car's colour), the start, the finish. */
function PlaceMenu({ staff }: { staff: boolean }) {
  const piece = useClass((s) => s.piece);
  const pieceColour = useClass((s) => s.pieceColour);
  const pieceModel = useClass((s) => s.pieceModel);
  const setPieceModel = useClass((s) => s.setPieceModel);
  const tool = useClass((s) => s.tool);
  const setPiece = useClass((s) => s.setPiece);
  const setPieceColour = useClass((s) => s.setPieceColour);
  const setTool = useClass((s) => s.setTool);
  const [open, setOpen] = useState(false);
  const dragging = useClass((s) => s.dragging !== null);
  const hasFinish = useClass((s) => s.room.board.finish !== null);
  const send = useClass((s) => s.send);
  const placing = tool === "piece" || tool === "start" || tool === "finish";
  // Dropped (or let go anywhere): the menu has done its work.
  const wasDragging = useRef(false);
  useEffect(() => {
    if (wasDragging.current && !dragging) setOpen(false);
    wasDragging.current = dragging;
  }, [dragging]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Put something on the board"
          title="Put something on the board"
          aria-pressed={placing}
          className={cn(
            "size-10 shrink-0 rounded-xl",
            placing ? "bg-ink text-paper hover:bg-ink" : "text-ink-2",
          )}
        >
          <Icon icon={PlusIcon} size={20} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        className={cn(
          "w-80 p-2 transition-opacity",
          // Out of the way while something is dragged over the board.
          dragging && "pointer-events-none opacity-0",
        )}
      >
        <p className="px-1 pb-1.5 text-xs text-ink-3">
          Drag one onto the board, or choose one and tap the board: each tap
          puts one down, facing the way of the lane.
        </p>
        <div className="grid grid-cols-3 gap-1">
          {PIECE_KINDS.map((kind) => (
            <DragPiece
              key={kind}
              item={{ kind }}
              onClick={() => {
                setPiece(kind);
                setOpen(false);
              }}
              className={cn(
                "flex touch-none flex-col items-center gap-1 rounded-xl p-2 text-center text-xs leading-tight text-ink-2 hover:bg-paper-2",
                tool === "piece" &&
                  piece === kind &&
                  "bg-paper-2 ring-2 ring-ink",
              )}
            >
              <PieceIcon kind={kind} colour={pieceColour} />
              {PIECE_WORDS[kind]}
            </DragPiece>
          ))}
        </div>
        <div className="mt-2 border-t border-line px-1 pt-2">
          <p className="pb-1.5 text-xs text-ink-3">
            Vehicle, each its real size: drag one on, or choose it for the cars
            you put down
          </p>
          <Vehicles
            drag
            value={pieceModel}
            onPick={(model) => {
              setPieceModel(model);
              setPiece("car");
              setOpen(false);
            }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-line px-1 pt-2">
          <span className="text-xs text-ink-3">Car colour</span>
          <Swatches
            value={pieceColour}
            onPick={setPieceColour}
            label="Car colour"
          />
        </div>
        {staff ? (
          <div className="mt-2 grid grid-cols-2 gap-1 border-t border-line pt-2">
            <DragPiece
              item={{ mark: "start" }}
              onClick={() => {
                setTool("start");
                setOpen(false);
              }}
              className={cn(
                buttonVariants({ size: "sm", variant: "ghost" }),
                "touch-none",
              )}
            >
              <Icon icon={PinIcon} />
              The start
            </DragPiece>
            <DragPiece
              item={{ mark: "finish" }}
              onClick={() => {
                setTool("finish");
                setOpen(false);
              }}
              className={cn(
                buttonVariants({ size: "sm", variant: "ghost" }),
                "touch-none",
              )}
            >
              <Icon icon={FinishIcon} />
              The finish
            </DragPiece>
            {hasFinish ? (
              <Button
                size="sm"
                variant="quiet"
                className="col-span-2"
                onClick={() => {
                  send({
                    type: "op",
                    clientOpId: crypto.randomUUID(),
                    op: { type: "finish.set", point: null },
                  });
                  setOpen(false);
                }}
              >
                Take the finish off
              </Button>
            ) : null}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** Whether a sideways-scrolling row has more to its left and right. */
function useScrollEdges() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState({ left: false, right: false });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setState((was) =>
      was.left === left && was.right === right ? was : { left, right },
    );
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    const watch = new ResizeObserver(update);
    watch.observe(el);
    return () => watch.disconnect();
  });
  return { ref, update, ...state };
}

type Clearing = { title: string; text: string; op: Op } | null;

/** Take a kind of thing off the board; the big ones ask first. */
export function ClearMenu({
  staff,
  trigger,
  side = "right",
  dark = false,
}: {
  staff: boolean;
  /** What opens it, in place of the dock's button. */
  trigger?: ReactElement;
  side?: "right" | "top";
  /** In the dark console: its menu dark too. */
  dark?: boolean;
}) {
  const me = useClass((s) => s.me);
  const send = useClass((s) => s.send);
  const mine = useClass(
    (s) => s.room.board.ink.filter((x) => x.by === s.me).length,
  );
  const ink = useClass((s) => s.room.board.ink.length);
  const labels = useClass((s) => s.room.board.labels.length);
  const pieces = useClass((s) => s.room.board.pieces.length);
  const [asking, setAsking] = useState<Clearing>(null);
  const clear = (op: Op) => send(newOp(op));
  const others = ink - mine;
  const empty = staff ? ink + labels + pieces === 0 : mine === 0;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={empty}>
          {trigger ?? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Clear the board"
              title="Clear the board"
              disabled={empty}
              className="size-10 shrink-0 rounded-xl text-ink-2"
            >
              <Icon icon={DeleteIcon} size={20} />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={side}
          align="start"
          className={cn("w-60", dark && "dark")}
        >
          <DropdownMenuLabel>Clear</DropdownMenuLabel>
          <DropdownMenuItem
            disabled={mine === 0}
            onSelect={() => clear({ type: "clear", what: "ink", by: me })}
          >
            My drawings ({mine})
          </DropdownMenuItem>
          {staff ? (
            <>
              <DropdownMenuItem
                disabled={others === 0}
                onSelect={() =>
                  clear({ type: "clear", what: "ink", by: "others" })
                }
              >
                Everyone else&rsquo;s drawings ({others})
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={ink === 0}
                onSelect={() => clear({ type: "clear", what: "ink" })}
              >
                All drawings ({ink})
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={labels === 0}
                onSelect={() => clear({ type: "clear", what: "labels" })}
              >
                All labels ({labels})
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={pieces === 0}
                onSelect={() =>
                  setAsking({
                    title: "Take every piece off?",
                    text: "Every car, cone and person goes, locked ones too. Drawings and labels stay.",
                    op: { type: "clear", what: "pieces" },
                  })
                }
              >
                All pieces ({pieces})
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() =>
                  setAsking({
                    title: "Clear the whole board?",
                    text: "Pieces, drawings, labels, the start and the finish all go. The roads stay.",
                    op: { type: "board.reset" },
                  })
                }
              >
                Everything
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{asking?.title}</AlertDialogTitle>
            <AlertDialogDescription>{asking?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => asking && clear(asking.op)}>
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * The tools in hand on the board (docs/live/classroom.md, Tools): move and
 * look round, draw, arrows and circles, the pointer, labels, pieces to put
 * down, the rubber, undo and clear. Each is offered only to those who may
 * use it; on a computer each has a key.
 */
export function ToolDock({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const perms = useClass((s) => s.room.people[s.me]?.perms);
  const tool = useClass((s) => s.tool);
  const undo = useClass((s) => s.undo);
  const canUndo = useClass((s) => s.made.length > 0);
  const canDraw = mayUse("pen", staff, perms);
  const canBoard = mayUse("piece", staff, perms);
  const edges = useScrollEdges();
  if (!canDraw && !canBoard) return null;

  return (
    <div
      ref={edges.ref}
      onScroll={edges.update}
      role="toolbar"
      aria-label="Board tools"
      className={cn(
        "flex items-center gap-1 rounded-2xl bg-surface/95 p-1 shadow-lg backdrop-blur md:flex-col",
        // On a phone the row can be wider than the screen: it scrolls, and
        // fades at the side that has more, so the rest is plainly there.
        edges.right && edges.left
          ? "[mask-image:linear-gradient(to_right,transparent,#000_2rem,#000_calc(100%-2rem),transparent)]"
          : edges.right
            ? "[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]"
            : edges.left
              ? "[mask-image:linear-gradient(to_right,transparent,#000_2.5rem)]"
              : null,
        className,
      )}
    >
      <ToolButton tool="move" label="Move and look round" icon={DragIcon} />
      {canDraw ? (
        <>
          <ToolButton tool="pen" label="Draw" icon={PenIcon} />
          <ToolButton
            tool="arrow"
            label="Draw an arrow"
            icon={ArrowRightIcon}
          />
          <ToolButton tool="circle" label="Circle something" icon={RingIcon} />
        </>
      ) : null}
      {staff ? (
        <ToolButton
          tool="pointer"
          label="Point (hold on the board)"
          icon={PointerIcon}
        />
      ) : null}
      {canBoard ? (
        <>
          <ToolButton tool="label" label="Write a label" icon="Aa" />
          <PlaceMenu staff={staff} />
        </>
      ) : null}
      <ToolButton tool="erase" label="Rub out" icon={EraserIcon} />
      <span
        className="mx-0.5 h-6 w-px shrink-0 bg-line md:mx-0 md:my-0.5 md:h-px md:w-6"
        aria-hidden
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Undo"
        title="Undo: take back the last thing you put down (Ctrl Z)"
        disabled={!canUndo}
        onClick={undo}
        className="size-10 shrink-0 rounded-xl text-ink-2"
      >
        <Icon icon={UndoIcon} size={20} />
      </Button>
      {canDraw || staff ? <ClearMenu staff={staff} /> : null}
      {canDraw && (tool === "pen" || tool === "arrow" || tool === "circle") ? (
        <PenOptions />
      ) : null}
    </div>
  );
}

/** What the tool in hand does, said once over the board. */
export function ToolHint({ className }: { className?: string }) {
  const tool = useClass((s) => s.tool);
  const piece = useClass((s) => s.piece);
  const model = useClass((s) => s.pieceModel);
  const name = pieceName(piece, model);
  const words: Partial<Record<Tool, string>> = {
    circle: "Drag out from the middle of what to circle.",
    pointer: "Hold on the board: everyone sees where you point.",
    label: "Tap where the label goes. Drag a label to move it.",
    piece: `Tap the board to put ${/^([AEIOU]|SUV)/.test(name) ? "an" : "a"} ${name === name.toUpperCase() ? name : name.toLowerCase()} there.`,
    erase: "Tap or drag over what should go.",
    start: "Tap where the car starts.",
    finish: "Tap where the drive ends.",
  };
  const text = words[tool];
  if (!text) return null;
  return (
    <p
      className={cn(
        "pointer-events-none rounded-full bg-ink/80 px-3 py-1.5 text-center text-xs font-medium text-paper shadow",
        className,
      )}
    >
      {text}
    </p>
  );
}

const TURN = Math.PI / 12;

/**
 * The piece the move tool picked: turn it, turn a car upside down or break
 * it down, paint it, lock it, take it off.
 */
/** The bar's frame, shared by a piece's and the marks' bars. */
const BAR =
  "flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl bg-surface/95 p-1 pl-3 shadow-lg backdrop-blur [scrollbar-width:none]";

/**
 * The school car or the finish, picked by the instructor: turn the car where
 * the next drive starts, line it up with its lane, or take the finish off.
 */
function MarkBar({
  mark,
  className,
}: {
  mark: typeof SCHOOL_CAR | typeof FINISH;
  className?: string;
}) {
  const send = useClass((s) => s.send);
  const select = useClass((s) => s.select);
  const carNow = useClass((s) => s.room.car);
  const start = useClass((s) => s.room.board.start);
  const car = parkedCar({ car: carNow, board: { start } });
  const op = (o: Op) => send(newOp(o));
  const place = (heading: number) =>
    op({ type: "start.set", pose: { ...car, heading } });
  const title =
    mark === SCHOOL_CAR ? "School car, where the drive starts" : "Finish";
  return (
    <div className={cn(BAR, className)} role="toolbar" aria-label={title}>
      <span className="mr-1 shrink-0 text-sm font-semibold whitespace-nowrap text-ink">
        {title}
      </span>
      {mark === SCHOOL_CAR ? (
        <>
          <Button
            size="icon"
            variant="ghost"
            className="size-9 shrink-0 -scale-x-100"
            aria-label="Turn it left"
            title="Turn it left ([)"
            onClick={() => place(car.heading - TURN)}
          >
            <Icon icon={RotateIcon} size={18} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-9 shrink-0"
            aria-label="Turn it right"
            title="Turn it right (])"
            onClick={() => place(car.heading + TURN)}
          >
            <Icon icon={RotateIcon} size={18} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-9 shrink-0"
            aria-label="Line it up with the lane"
            title="Line it up with the lane"
            onClick={() => place(headingAt(car.x, car.z))}
          >
            <Icon icon={RoadIcon} size={18} />
          </Button>
        </>
      ) : (
        <Button
          size="icon"
          variant="ghost"
          className="size-9 shrink-0 text-danger"
          aria-label="Take the finish off"
          title="Take the finish off (Delete)"
          onClick={() => {
            op({ type: "finish.set", point: null });
            select(null);
          }}
        >
          <Icon icon={DeleteIcon} size={18} />
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        className="size-9 shrink-0"
        aria-label="Done"
        title="Done (Esc)"
        onClick={() => select(null)}
      >
        <Icon icon={CheckIcon} size={18} />
      </Button>
    </div>
  );
}

export function SelectedPieceBar({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const mark = useClass((s) =>
    s.selected === SCHOOL_CAR &&
    s.room.control.holder === null &&
    !s.hostDriving
      ? SCHOOL_CAR
      : s.selected === FINISH && s.room.board.finish
        ? FINISH
        : null,
  );
  if (staff && mark) return <MarkBar mark={mark} className={className} />;
  return <PieceBar staff={staff} className={className} />;
}

function PieceBar({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const selected = useClass((s) =>
    s.selected ? s.room.board.pieces.find((p) => p.id === s.selected) : null,
  );
  const canBoard = useClass((s) =>
    mayUse("piece", staff, s.room.people[s.me]?.perms),
  );
  const send = useClass((s) => s.send);
  const select = useClass((s) => s.select);
  if (!selected || !canBoard) return null;
  const op = (o: Op) => send(newOp(o));
  // A learner can't change a locked piece; staff unlock it first to turn it.
  const fixed = selected.locked && !staff;
  const vehicle = VEHICLES.includes(selected.kind);
  const flipped = selected.kind === "flipped-car";
  const broken = selected.kind === "broken-down";
  const turn = (by: number) =>
    op({
      type: "piece.move",
      id: selected.id,
      pose: { ...selected.pose, heading: selected.pose.heading + by },
    });
  const become = (kind: PieceKind) =>
    op({
      type: "piece.set",
      id: selected.id,
      kind: selected.kind === kind ? "car" : kind,
    });
  const flipWords = flipped
    ? "Put it back on its wheels"
    : "Turn it upside down";
  const breakWords = broken
    ? "Hazards off: it drives again"
    : "Broken down, hazards on";
  return (
    <div
      className={cn(BAR, className)}
      role="toolbar"
      aria-label={pieceName(selected.kind, selected.model)}
    >
      <span className="mr-1 shrink-0 text-sm font-semibold whitespace-nowrap text-ink">
        {pieceName(selected.kind, selected.model)}
        {selected.locked ? (
          <span className="ml-1 font-normal text-ink-3">(locked)</span>
        ) : null}
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="size-9 shrink-0 -scale-x-100"
        aria-label="Turn it left"
        title="Turn it left ([)"
        disabled={selected.locked}
        onClick={() => turn(-TURN)}
      >
        <Icon icon={RotateIcon} size={18} />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-9 shrink-0"
        aria-label="Turn it right"
        title="Turn it right (])"
        disabled={selected.locked}
        onClick={() => turn(TURN)}
      >
        <Icon icon={RotateIcon} size={18} />
      </Button>
      {vehicle ? (
        <>
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "size-9 shrink-0",
              flipped && "bg-ink text-paper hover:bg-ink",
            )}
            aria-pressed={flipped}
            aria-label={flipWords}
            title={flipWords}
            disabled={fixed}
            onClick={() => become("flipped-car")}
          >
            <Icon icon={RefreshIcon} size={18} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "size-9 shrink-0",
              broken && "bg-amber text-ink hover:bg-amber",
            )}
            aria-pressed={broken}
            aria-label={breakWords}
            title={breakWords}
            disabled={fixed}
            onClick={() => become("broken-down")}
          >
            <Icon icon={WarningIcon} size={18} />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="size-9 shrink-0"
                aria-label="Change the vehicle"
                title="Change the vehicle"
                disabled={fixed}
              >
                <Icon icon={CarIcon} size={18} />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" className="w-80 p-2">
              <Vehicles
                value={selected.model ?? "saloon"}
                onPick={(model) =>
                  op({ type: "piece.set", id: selected.id, model })
                }
              />
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="size-9 shrink-0"
                aria-label="Paint it"
                title="Paint it"
                disabled={fixed}
              >
                <span
                  className="size-5 rounded-full ring-1 ring-line"
                  style={{
                    background:
                      CAR_COLOURS[selected.colour] ?? CAR_COLOURS.blue,
                  }}
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" className="w-auto p-2">
              <Swatches
                value={selected.colour}
                label="Paint it"
                onPick={(colour) =>
                  op({ type: "piece.set", id: selected.id, colour })
                }
              />
            </PopoverContent>
          </Popover>
        </>
      ) : null}
      {staff ? (
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "size-9 shrink-0",
            selected.locked && "bg-ink text-paper hover:bg-ink",
          )}
          aria-pressed={selected.locked}
          aria-label={selected.locked ? "Unlock it" : "Lock it in place"}
          title={selected.locked ? "Unlock it" : "Lock it in place"}
          onClick={() =>
            op({
              type: "piece.lock",
              id: selected.id,
              locked: !selected.locked,
            })
          }
        >
          <Icon icon={LockIcon} size={18} />
        </Button>
      ) : null}
      <Button
        size="icon"
        variant="ghost"
        className="size-9 shrink-0 text-danger"
        aria-label="Take it off the board"
        title="Take it off the board (Delete)"
        disabled={fixed}
        onClick={() => {
          op({ type: "piece.remove", id: selected.id });
          select(null);
        }}
      >
        <Icon icon={DeleteIcon} size={18} />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-9 shrink-0"
        aria-label="Done"
        title="Done (Esc)"
        onClick={() => select(null)}
      >
        <Icon icon={CheckIcon} size={18} />
      </Button>
    </div>
  );
}

/** The words for a label, asked where the label tool was used. */
export function LabelForm({
  at,
  onDone,
  className,
}: {
  at: Point;
  onDone: () => void;
  className?: string;
}) {
  const send = useClass((s) => s.send);
  const [text, setText] = useState("");
  return (
    <form
      className={cn(
        "flex items-center gap-1.5 rounded-2xl bg-surface p-1.5 shadow-lg",
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        send(newOp({ type: "label.add", x: at.x, z: at.z, text }));
        onDone();
      }}
    >
      <Input
        autoFocus
        value={text}
        maxLength={40}
        onChange={(e) => setText(e.target.value)}
        placeholder="Label, e.g. Give way"
        aria-label="Label"
        className="h-9 w-48"
        onKeyDown={(e) => e.key === "Escape" && onDone()}
      />
      <Button type="submit" size="sm" variant="ink" disabled={!text.trim()}>
        Add
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-9"
        aria-label="Cancel"
        onClick={onDone}
      >
        <Icon icon={CloseIcon} size={16} />
      </Button>
    </form>
  );
}
