import {
  INK_COLOURS,
  PIECE_KINDS,
  type PieceKind,
  type Point,
} from "@workspace/live-protocol/board";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  DeleteIcon,
  DragIcon,
  FinishIcon,
  LockIcon,
  PenIcon,
  PinIcon,
  PlusIcon,
  PointerIcon,
  RotateIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";

import { INK, PIECE_WORDS } from "~/lib/class/board-view";
import { type Tool, useClass } from "~/lib/class/store";

import { PieceArt } from "./board/piece-art";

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
      title={label}
      onClick={() => setTool(tool)}
      className={cn(
        "relative size-10 shrink-0 rounded-xl",
        active ? "bg-ink text-paper hover:bg-ink" : "text-ink-2",
      )}
    >
      {typeof icon === "string" ? (
        <span className="font-display text-[15px] font-bold">{icon}</span>
      ) : (
        <Icon icon={icon} size={20} />
      )}
      {children}
    </Button>
  );
}

function PieceIcon({ kind }: { kind: PieceKind }) {
  return (
    <svg viewBox="-3 -3 6 6" className="size-7" aria-hidden>
      <g
        transform={
          kind.includes("car") || kind === "broken-down"
            ? "scale(1.15)"
            : "scale(3)"
        }
      >
        <PieceArt kind={kind} colour="blue" />
      </g>
    </svg>
  );
}

/**
 * The tools in hand on the board (docs/live/classroom.md, Tools): move and
 * look round, draw and arrows, the pointer, labels, pieces to put down,
 * and rubbing out. Each is offered only to those who may use it.
 */
export function ToolDock({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const me = useClass((s) => s.room.people[s.me]);
  const piece = useClass((s) => s.piece);
  const tool = useClass((s) => s.tool);
  const ink = useClass((s) => s.ink);
  const setPiece = useClass((s) => s.setPiece);
  const setTool = useClass((s) => s.setTool);
  const setInk = useClass((s) => s.setInk);
  const [placing, setPlacing] = useState(false);
  const canDraw = staff || Boolean(me?.perms.draw);
  const canBoard = staff || Boolean(me?.perms.board);
  if (!canDraw && !canBoard) return null;

  return (
    <div
      role="toolbar"
      aria-label="Board tools"
      className={cn(
        "flex items-center gap-1 rounded-2xl bg-surface/95 p-1 shadow-lg backdrop-blur md:flex-col",
        className,
      )}
    >
      <ToolButton tool="move" label="Move and look round" icon={DragIcon} />
      {canDraw ? (
        <>
          <ToolButton tool="pen" label="Draw" icon={PenIcon}>
            <span
              className="absolute right-1.5 bottom-1.5 size-2 rounded-full ring-1 ring-paper"
              style={{ background: INK[ink].css }}
            />
          </ToolButton>
          <ToolButton
            tool="arrow"
            label="Draw an arrow"
            icon={ArrowRightIcon}
          />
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
        <ToolButton tool="label" label="Write a label" icon="Aa" />
      ) : null}
      {canBoard ? (
        <Popover open={placing} onOpenChange={setPlacing}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Put something on the board"
              title="Put something on the board"
              aria-pressed={
                tool === "piece" || tool === "start" || tool === "finish"
              }
              className={cn(
                "size-10 shrink-0 rounded-xl",
                tool === "piece" || tool === "start" || tool === "finish"
                  ? "bg-ink text-paper hover:bg-ink"
                  : "text-ink-2",
              )}
            >
              <Icon icon={PlusIcon} size={20} />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="right" align="start" className="w-64 p-2">
            <p className="px-1 pb-1.5 text-xs text-ink-3">
              Choose, then tap the board. It faces the way of the lane.
            </p>
            <div className="grid grid-cols-3 gap-1">
              {PIECE_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    setPiece(kind);
                    setPlacing(false);
                  }}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl p-2 text-center text-[11px] leading-tight text-ink-2 hover:bg-paper-2",
                    tool === "piece" &&
                      piece === kind &&
                      "bg-paper-2 ring-2 ring-ink",
                  )}
                >
                  <PieceIcon kind={kind} />
                  {PIECE_WORDS[kind]}
                </button>
              ))}
            </div>
            {staff ? (
              <div className="mt-2 grid grid-cols-2 gap-1 border-t border-line pt-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setTool("start");
                    setPlacing(false);
                  }}
                >
                  <Icon icon={PinIcon} />
                  The start
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setTool("finish");
                    setPlacing(false);
                  }}
                >
                  <Icon icon={FinishIcon} />
                  The finish
                </Button>
              </div>
            ) : null}
          </PopoverContent>
        </Popover>
      ) : null}
      <ToolButton tool="erase" label="Rub out" icon={DeleteIcon} />
      {canDraw && (tool === "pen" || tool === "arrow") ? (
        <div
          className="flex gap-1 border-line p-1 max-md:border-l md:flex-col md:border-t"
          role="radiogroup"
          aria-label="Colour"
        >
          {INK_COLOURS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={ink === c}
              aria-label={INK[c].label}
              onClick={() => setInk(c)}
              className={cn(
                "size-6 rounded-full ring-offset-2 ring-offset-surface",
                ink === c ? "ring-2 ring-ink" : "ring-1 ring-line",
              )}
              style={{ background: INK[c].css }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** What the tool in hand does, said once over the board. */
export function ToolHint({ className }: { className?: string }) {
  const tool = useClass((s) => s.tool);
  const piece = useClass((s) => s.piece);
  const words: Partial<Record<Tool, string>> = {
    pointer: "Hold on the board: everyone sees where you point.",
    label: "Tap where the label goes.",
    piece: `Tap the board to put a ${PIECE_WORDS[piece].toLowerCase()} there.`,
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

/** The piece the move tool picked: turn it, lock it, take it off. */
export function SelectedPieceBar({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const selected = useClass((s) =>
    s.selected ? s.room.board.pieces.find((p) => p.id === s.selected) : null,
  );
  const canBoard = useClass(
    (s) => staff || Boolean(s.room.people[s.me]?.perms.board),
  );
  const send = useClass((s) => s.send);
  const select = useClass((s) => s.select);
  if (!selected || !canBoard) return null;
  const op = (o: Parameters<typeof send>[0] & { type: "op" }) => send(o);
  const turn = (by: number) =>
    op({
      type: "op",
      clientOpId: crypto.randomUUID(),
      op: {
        type: "piece.move",
        id: selected.id,
        pose: { ...selected.pose, heading: selected.pose.heading + by },
      },
    });
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-2xl bg-surface/95 p-1 pl-3 shadow-lg backdrop-blur",
        className,
      )}
      role="toolbar"
      aria-label={PIECE_WORDS[selected.kind]}
    >
      <span className="mr-1 text-sm font-semibold text-ink">
        {PIECE_WORDS[selected.kind]}
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="size-9 -scale-x-100"
        aria-label="Turn it left"
        disabled={selected.locked}
        onClick={() => turn(-TURN)}
      >
        <Icon icon={RotateIcon} size={18} />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-9"
        aria-label="Turn it right"
        disabled={selected.locked}
        onClick={() => turn(TURN)}
      >
        <Icon icon={RotateIcon} size={18} />
      </Button>
      {staff ? (
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "size-9",
            selected.locked && "bg-ink text-paper hover:bg-ink",
          )}
          aria-pressed={selected.locked}
          aria-label={selected.locked ? "Unlock it" : "Lock it in place"}
          onClick={() =>
            op({
              type: "op",
              clientOpId: crypto.randomUUID(),
              op: {
                type: "piece.lock",
                id: selected.id,
                locked: !selected.locked,
              },
            })
          }
        >
          <Icon icon={LockIcon} size={18} />
        </Button>
      ) : null}
      <Button
        size="icon"
        variant="ghost"
        className="size-9 text-danger"
        aria-label="Take it off the board"
        onClick={() => {
          op({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: { type: "piece.remove", id: selected.id },
          });
          select(null);
        }}
      >
        <Icon icon={DeleteIcon} size={18} />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-9"
        aria-label="Done"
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
        send({
          type: "op",
          clientOpId: crypto.randomUUID(),
          op: { type: "label.add", x: at.x, z: at.z, text },
        });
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
