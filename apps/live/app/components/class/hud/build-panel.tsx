/**
 * The sidebar's Build tab, a strategy game's build menu
 * (docs/live/game-ui.md, rules 4 to 7): three tabs that never scroll
 * (vehicles, what goes on the road, the drive's start and finish), every
 * piece a picture tile with its name on a band, dragged onto a road
 * (owner, 2026-12-19: "it MUST be drag and drop"). Over the board the
 * piece shows where it would land on a green footprint, red where it
 * cannot go, with a word on why. A tile's real length is in its tooltip.
 */
import { BOARD_CARS, CAR_THUMB_SIZE, sizeOf } from "@workspace/board-core/cars";
import { PIECE_KINDS, type PieceKind } from "@workspace/live-protocol/board";
import { footprint } from "@workspace/live-protocol/footprint";
import { Icon } from "@workspace/ui/components/icons/icon";
import { FinishIcon, PinIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";

import { PIECE_WORDS } from "~/lib/class/board-view";
import { type DragItem, useClass } from "~/lib/class/store";

import { DragPiece, PieceIcon } from "../board/piece-icon";
import { Swatches } from "../tool-dock";
import { Tip } from "./command-key";

/** Kinds that are cars: their size is the chosen vehicle's. */
const CAR_KINDS: readonly PieceKind[] = ["car", "flipped-car", "broken-down"];

/**
 * A build tile: the picture fills it, lit from above, its name on a band
 * along the bottom, the way a strategy game shows what it can build.
 */
const TILE =
  "group relative flex aspect-[5/4] w-full cursor-grab touch-none flex-col overflow-hidden rounded-[4px] border border-white/10 bg-paper-2 bg-[radial-gradient(ellipse_at_50%_35%,rgb(255_255_255/0.12),transparent_70%)] text-ink-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_0_rgb(0_0_0/0.55)] transition-colors hover:border-route-cyan/70 hover:text-ink active:cursor-grabbing";

/** The picture's room in a tile, above its name. */
const PICTURE = "flex min-h-0 flex-1 items-center justify-center px-1.5 pt-1.5";

type Tab = "vehicles" | "road" | "drive";

const TABS: { value: Tab; label: string }[] = [
  { value: "vehicles", label: "Vehicles" },
  { value: "road", label: "On the road" },
  { value: "drive", label: "The drive" },
];

function metres(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1)} m`;
}

/** One tile, its tooltip saying what it is and how long. */
function Tile({
  item,
  name,
  help,
  className,
  children,
}: {
  item: DragItem;
  name: string;
  help: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tip label={name} help={help} side="left">
      <span className="block">
        <DragPiece item={item} className={cn(TILE, className)}>
          <span className={PICTURE}>{children}</span>
          <span className="line-clamp-2 bg-black/45 px-1 py-[3px] text-center text-[11px] leading-tight font-medium group-hover:bg-route-cyan/25">
            {name}
          </span>
        </DragPiece>
      </span>
    </Tip>
  );
}

function Paint() {
  const colour = useClass((s) => s.pieceColour);
  const setPieceColour = useClass((s) => s.setPieceColour);
  return (
    <div className="mt-2 flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-ink-3">Paint</span>
      <Swatches
        value={colour}
        label="Paint for new cars"
        onPick={setPieceColour}
      />
    </div>
  );
}

export function BuildPanel() {
  const model = useClass((s) => s.pieceModel);
  const colour = useClass((s) => s.pieceColour);
  const [tab, setTab] = useState<Tab>("vehicles");

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div
        role="radiogroup"
        aria-label="What to build"
        className="grid shrink-0 grid-cols-3 gap-1 rounded-[4px] bg-black/30 p-0.5"
      >
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={tab === t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "h-7 cursor-pointer rounded-[3px] text-xs font-semibold",
              tab === t.value
                ? "bg-white/10 text-ink"
                : "text-ink-3 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
        {tab === "vehicles" ? (
          <>
            <div className="grid grid-cols-3 gap-1.5 xl:grid-cols-4">
              {BOARD_CARS.map((car) => (
                <Tile
                  key={car.id}
                  item={{ kind: "car", model: car.id }}
                  name={car.label}
                  help={`${metres(sizeOf(car.id).length)} long, as on a real road. Drag it onto a road.`}
                >
                  <img
                    src={car.thumb}
                    alt=""
                    width={CAR_THUMB_SIZE.width}
                    height={CAR_THUMB_SIZE.height}
                    draggable={false}
                    className="w-full scale-110 object-contain drop-shadow-[0_3px_2px_rgb(0_0_0/0.5)]"
                  />
                </Tile>
              ))}
            </div>
            <Paint />
          </>
        ) : tab === "road" ? (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {PIECE_KINDS.map((kind) => (
                <Tile
                  key={kind}
                  item={{ kind }}
                  name={PIECE_WORDS[kind]}
                  help={`${metres(
                    CAR_KINDS.includes(kind)
                      ? sizeOf(model).length
                      : footprint(kind).length,
                  )} long. Drag it onto a road${kind === "pedestrian" ? " or the pavement" : ""}.`}
                >
                  <PieceIcon kind={kind} colour={colour} className="size-10" />
                </Tile>
              ))}
            </div>
            <Paint />
          </>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <Tile
              item={{ mark: "start" }}
              name="The start"
              help="Where the school car waits for the next drive. Drag it onto a lane."
            >
              <Icon icon={PinIcon} size={26} />
            </Tile>
            <Tile
              item={{ mark: "finish" }}
              name="The finish"
              help="A car crossing it tells the class it made it. Drag it onto a road."
            >
              <Icon icon={FinishIcon} size={26} />
            </Tile>
          </div>
        )}
      </div>
    </div>
  );
}
