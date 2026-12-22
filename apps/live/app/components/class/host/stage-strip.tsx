import { learners, type Person } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  HandIcon,
  MicIcon,
} from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import { useMemo } from "react";

import { VideoTile } from "~/components/room/video-tile";
import { useClass } from "~/lib/class/store";
import { initials } from "~/lib/names";

/**
 * How many learners the strip names before "and N more": two rows and the
 * line under them stay within the video's height, so a third hand going
 * up never pushes the tabs below down under the instructor's finger.
 */
const SHOWN = 2;

/**
 * The faces of the room, for the instructor: their own camera (or their
 * initials) and the learners who are doing something (driving, talking,
 * a hand up), the rest counted. Learners have no cameras (data), so a
 * learner is their initials, ringed green while they talk.
 */
export function StageStrip({
  stream,
  name,
  compact = false,
  stacked = false,
  className,
}: {
  stream: MediaStream | null;
  name: string;
  /** Under the board on a narrow screen: a smaller picture. */
  compact?: boolean;
  /** In the game frame's narrow column: the picture over the names. */
  stacked?: boolean;
  className?: string;
}) {
  const people = useClass((s) => s.room.people);
  const holder = useClass((s) => s.room.control.holder);
  const camOn = useClass((s) => s.camOn);
  const openPanel = useClass((s) => s.openPanel);

  const { stage, rest } = useMemo(() => {
    const all = learners(people);
    const busy = (p: Person) =>
      p.id === holder ? 3 : p.mic ? 2 : p.hand !== null ? 1 : 0;
    const stage = all
      .filter((p) => busy(p) > 0)
      .sort((a, b) => busy(b) - busy(a) || (a.hand ?? 0) - (b.hand ?? 0));
    return {
      stage: stage.slice(0, SHOWN),
      rest: all.length - Math.min(stage.length, SHOWN),
    };
  }, [people, holder]);

  return (
    <div
      className={cn(
        "flex shrink-0 gap-3",
        stacked && "flex-col gap-2",
        className,
      )}
    >
      <VideoTile
        stream={camOn ? stream : null}
        name={name}
        you
        className={cn(
          "shrink-0",
          stacked ? "w-full rounded-sm" : compact ? "w-28" : "w-[46%]",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        {stage.length === 0 ? (
          <p className="text-sm text-ink-3">Nobody is talking or driving.</p>
        ) : (
          stage.map((p) => (
            <div key={p.id} className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full bg-paper-2 text-xs font-semibold text-ink-2",
                  p.mic &&
                    "ring-2 ring-kenya-green ring-offset-1 ring-offset-surface",
                )}
              >
                {initials(p.name)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">
                {p.name}
              </span>
              <Icon
                icon={p.id === holder ? CarIcon : p.mic ? MicIcon : HandIcon}
                size={16}
                className={
                  p.mic || p.id === holder ? "text-kenya-green" : "text-ink-3"
                }
              />
            </div>
          ))
        )}
        {rest > 0 ? (
          <button
            type="button"
            onClick={() => openPanel("people")}
            className="w-fit cursor-pointer text-left text-xs text-ink-3 hover:text-ink"
          >
            {stage.length ? `and ${rest} more listening` : `${rest} listening`}
          </button>
        ) : null}
      </div>
    </div>
  );
}
