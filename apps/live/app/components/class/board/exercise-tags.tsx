/**
 * Words on the board for the exercise (docs/live/exercises.md): "Start"
 * just behind the start's bay, on the ground the car sets off from, and
 * "Finish" over the chequered line, so every seat reads where the drive
 * begins and ends without opening a panel.
 */
import { Html } from "@react-three/drei";
import { cn } from "@workspace/ui/lib/utils";
import { memo } from "react";

import { useClass } from "~/lib/class/store";

/** How far behind the start's middle its tag sits, metres. */
const BEHIND = 3.7;

function Tag({
  at,
  height,
  className,
  children,
}: {
  at: [number, number];
  height: number;
  className: string;
  children: string;
}) {
  return (
    <Html
      position={[at[0], height, at[1]]}
      center
      zIndexRange={[10, 0]}
      style={{ pointerEvents: "none" }}
    >
      <span
        className={cn(
          "rounded-[4px] px-1.5 py-px text-[11px] font-bold whitespace-nowrap shadow-md",
          className,
        )}
      >
        {children}
      </span>
    </Html>
  );
}

export const ExerciseTags = memo(function ExerciseTags() {
  const start = useClass((s) => s.room.board.start);
  const finish = useClass((s) => s.room.board.finish);
  return (
    <>
      {start ? (
        <Tag
          at={[
            start.x - Math.sin(start.heading) * BEHIND,
            start.z + Math.cos(start.heading) * BEHIND,
          ]}
          height={0.3}
          className="bg-[#1e8449] text-white ring-1 ring-white/70"
        >
          Start
        </Tag>
      ) : null}
      {finish ? (
        <Tag
          at={[finish.x, finish.z]}
          height={3.1}
          className="bg-white text-black ring-1 ring-black/70"
        >
          Finish
        </Tag>
      ) : null}
    </>
  );
});
