import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type Car = { x: number; y: number; turn: number; colour: string; id: string };

/** The cars the stand-in draws: one per placed piece in a real class. */
const SAMPLE_CARS: Car[] = [
  { id: "a", x: 215, y: 70, turn: 0, colour: "var(--rush)" },
  { id: "b", x: 335, y: 185, turn: 270, colour: "var(--plate-blue)" },
  { id: "c", x: 70, y: 215, turn: 90, colour: "var(--amber)" },
  { id: "d", x: 185, y: 335, turn: 180, colour: "var(--kenya-green)" },
];

function CarTop({ x, y, turn, colour }: Car) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect x={-9} y={-15} width={18} height={30} rx={5} fill={colour} />
      <rect
        x={-7}
        y={-8}
        width={14}
        height={8}
        rx={2}
        fill="#1d2230"
        opacity={0.7}
      />
    </g>
  );
}

/**
 * A stand-in for the live 3D table (docs/live/classroom.md): a top view of
 * a small town with a roundabout, drawn in SVG, until the board moves into
 * packages/board (docs/live/monorepo.md, step 5) and the class shares it.
 */
export function BoardStage({
  className,
  cars = SAMPLE_CARS,
  caption = "Sample board",
  children,
}: {
  className?: string;
  cars?: Car[];
  caption?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl bg-[#cfe3b8] dark:bg-[#2c3b26]",
        className,
      )}
    >
      <svg
        viewBox="0 0 400 400"
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 size-full overflow-visible"
        role="img"
        aria-label="The board: roads, a roundabout and cars, seen from above"
      >
        {/* Roads run past the square so a tall or wide frame shows them
            reaching its edges (the frame clips, the svg does not). */}
        <g fill="#5b6070">
          <rect x={170} y={-800} width={60} height={2000} />
          <rect x={-800} y={170} width={2000} height={60} />
        </g>
        <circle cx={200} cy={200} r={62} fill="#5b6070" />
        <circle
          cx={200}
          cy={200}
          r={30}
          fill="#9ccb7d"
          stroke="#f4f1e8"
          strokeWidth={3}
        />
        <g stroke="#f4f1e8" strokeWidth={2} strokeDasharray="10 10">
          <line x1={200} y1={-800} x2={200} y2={134} />
          <line x1={200} y1={266} x2={200} y2={1200} />
          <line x1={-800} y1={200} x2={134} y2={200} />
          <line x1={266} y1={200} x2={1200} y2={200} />
        </g>
        <g fill="#f4f1e8">
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={174 + i * 11} y={142} width={7} height={18} />
          ))}
        </g>
        <g fill="#e7dcc4" stroke="#b9ab8c">
          <rect x={30} y={30} width={90} height={70} rx={6} />
          <rect x={280} y={36} width={84} height={96} rx={6} />
          <rect x={36} y={284} width={96} height={76} rx={6} />
          <rect x={286} y={290} width={78} height={70} rx={6} />
        </g>
        {cars.map((car) => (
          <CarTop key={car.id} {...car} />
        ))}
      </svg>
      <span className="absolute top-3 left-3 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-medium text-paper">
        {caption}
      </span>
      {children}
    </div>
  );
}
