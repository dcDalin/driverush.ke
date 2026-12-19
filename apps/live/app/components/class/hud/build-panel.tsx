/**
 * The sidebar's Build tab, a strategy game's build menu: every piece and
 * vehicle as a tile with its picture, dragged onto a road (owner,
 * 2026-12-19: "adding a car etc should be drag and drop"). Over the board
 * the piece shows where it would land on a green footprint, red on the
 * grass, on the strips down the middle or where something stands, and is
 * refused there. A tile's real length sits in its corner, where a game
 * shows a cost.
 */
import { BOARD_CARS, CAR_THUMB_SIZE, sizeOf } from "@workspace/board-core/cars";
import { PIECE_KINDS, type PieceKind } from "@workspace/live-protocol/board";
import { footprint } from "@workspace/live-protocol/footprint";
import { Icon } from "@workspace/ui/components/icons/icon";
import { FinishIcon, PinIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { PIECE_WORDS } from "~/lib/class/board-view";
import { useClass } from "~/lib/class/store";

import { DragPiece, PieceIcon } from "../board/piece-icon";
import { Swatches } from "../tool-dock";

/** Kinds that are cars: their size is the chosen vehicle's. */
const CAR_KINDS: readonly PieceKind[] = ["car", "flipped-car", "broken-down"];

const TILE =
  "relative flex cursor-grab touch-none flex-col items-center justify-end gap-1 rounded-md bg-paper-2 px-1 pt-2 pb-1.5 text-center text-[11px] leading-tight font-medium text-ink-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_2px_0_rgb(0_0_0/0.5)] hover:bg-paper-3 hover:text-ink active:cursor-grabbing";

function metres(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1)} m`;
}

function Length({ children }: { children: ReactNode }) {
  return (
    <span className="absolute top-1 right-1 font-mono text-[9px] leading-none text-ink-4">
      {children}
    </span>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-3 mb-1.5 text-xs font-semibold text-ink-3 first:mt-0">
      {children}
    </h3>
  );
}

/** A click on a tile: it goes down by dragging, so say how. */
function hint() {
  toast("Drag it onto a road", {
    id: "build-hint",
    description: "Hold it, move it over the board and let go.",
  });
}

export function BuildPanel() {
  const model = useClass((s) => s.pieceModel);
  const colour = useClass((s) => s.pieceColour);
  const setPieceColour = useClass((s) => s.setPieceColour);

  return (
    <div className="h-full overflow-y-auto pr-1 [scrollbar-width:thin]">
      <p className="mb-2 text-xs leading-relaxed text-ink-3">
        Drag one onto a road and let go. It turns to face its lane. Where it
        shows red it can&rsquo;t go: the grass, the strips down the middle, or
        something already there.
      </p>

      <Heading>Vehicles</Heading>
      <div className="grid grid-cols-4 gap-1.5">
        {BOARD_CARS.map((car) => (
          <DragPiece
            key={car.id}
            item={{ kind: "car", model: car.id }}
            onClick={hint}
            className={TILE}
          >
            <Length>{metres(sizeOf(car.id).length)}</Length>
            <img
              src={car.thumb}
              alt=""
              width={CAR_THUMB_SIZE.width}
              height={CAR_THUMB_SIZE.height}
              draggable={false}
              className="aspect-[320/166] w-full object-contain"
            />
            {car.label}
          </DragPiece>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-ink-3">Paint for new cars</span>
        <Swatches
          value={colour}
          label="Paint for new cars"
          onPick={setPieceColour}
        />
      </div>

      <Heading>On the road</Heading>
      <div className="grid grid-cols-3 gap-1.5">
        {PIECE_KINDS.map((kind) => (
          <DragPiece
            key={kind}
            item={{ kind }}
            onClick={hint}
            className={cn(TILE, "min-h-[76px]")}
          >
            <Length>
              {metres(
                CAR_KINDS.includes(kind)
                  ? sizeOf(model).length
                  : footprint(kind).length,
              )}
            </Length>
            <PieceIcon kind={kind} colour={colour} className="size-9" />
            {PIECE_WORDS[kind]}
          </DragPiece>
        ))}
      </div>

      <Heading>The drive</Heading>
      <div className="grid grid-cols-2 gap-1.5">
        <DragPiece
          item={{ mark: "start" }}
          onClick={hint}
          className={cn(TILE, "flex-row justify-center py-3 text-xs")}
        >
          <Icon icon={PinIcon} size={18} />
          The start
        </DragPiece>
        <DragPiece
          item={{ mark: "finish" }}
          onClick={hint}
          className={cn(TILE, "flex-row justify-center py-3 text-xs")}
        >
          <Icon icon={FinishIcon} size={18} />
          The finish
        </DragPiece>
      </div>
    </div>
  );
}
