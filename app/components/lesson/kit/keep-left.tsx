/**
 * `<KeepLeft>`: a film of a two-way Kenyan country road in 3D, on the
 * scenes' stage with the overtaking scene's road and roadside
 * (`world3d/overtake-world.tsx`), riding along with a slow lorry. Kenya
 * keeps left: your car (in the school's paint) waits behind the lorry while
 * a matatu comes by in its own half, pulls out once the road ahead is
 * clear, passes, and comes back to the left; a boda keeps to the left edge
 * and pulls in at a stage. It loops for ever with no seam
 * (`lib/lesson/keep-left-film.ts`). Not scored (`mode="watch"`, the only
 * mode): done after one cycle.
 *
 *     <KeepLeft id="keep-left" mode="watch">
 *       Watch where each vehicle drives.
 *     </KeepLeft>
 */
import * as React from "react";

import {
  FILM,
  FILM_MOMENTS,
  FILM_SIGNALS,
  LORRY_TRACK,
  PERIOD,
  STRIP,
} from "~/lib/lesson/keep-left-film";
import { VIEW } from "~/lib/lesson/overtake";
import { METRE } from "~/lib/lesson/sim/drive";

import { useBlock } from "../lesson-runtime";
import type { Shot } from "../world3d/camera";
import type { CastMember } from "../world3d/cast";
import {
  bodaStage,
  chooseGround,
  FollowCamera,
  H,
  roadside,
  RoadsideBillboards,
} from "../world3d/overtake-world";
import { SceneStage } from "../world3d/scene-stage";
import type { TeachMoment } from "../world3d/teach";
import { Prompt } from "./parts";

/** The road end to end, from the dukas on the far side to the near verge. */
const SHOT: Shot = {
  box: {
    x0: -2 / METRE,
    x1: (VIEW + 2) / METRE,
    z0: -40 / METRE,
    z1: (H - 10) / METRE,
  },
  tall: 3,
  yaw: -8,
  pitch: 36,
  trim: 0,
};

const GROUND = chooseGround(true);
const SIDE = roadside(STRIP, -700, 2000);
const BODAS = bodaStage(STRIP, -700, 2000);

const LOOKS: Record<string, CastMember["look"]> = {
  you: { vehicle: "you" },
  matatu: { vehicle: "matatu" },
  "oncoming-car": { vehicle: "car-silver" },
  boda: { boda: true },
  "oncoming-boda": { boda: true },
};

const CAST: readonly CastMember[] = [
  ...BODAS,
  {
    id: "lorry",
    look: { vehicle: "lorry" },
    kind: "lorry",
    track: LORRY_TRACK,
  },
  ...FILM.map((actor): CastMember => ({
    id: actor.id,
    look: LOOKS[actor.id] ?? { vehicle: "car-silver" },
    kind: actor.kind,
    track: actor.track,
    // Mirror and signal before each move: out, then back in.
    signals: actor.id === "you" ? FILM_SIGNALS : undefined,
  })),
];

const MOMENTS: readonly TeachMoment[] = [
  {
    at: FILM_MOMENTS.oncoming,
    actor: "matatu",
    text: "Coming the other way, in its own half",
  },
  {
    at: FILM_MOMENTS.out,
    actor: "you",
    text: "Out only once the road ahead is clear",
  },
  { at: FILM_MOMENTS.back, actor: "you", text: "Back to the left once past" },
];

export function KeepLeft({
  children,
}: {
  id: string;
  mode?: "watch";
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const { active, result, complete, setFooter, preview } = block;
  const [watched, setWatched] = React.useState(
    () => block.settled || preview || Boolean(block.savedState),
  );
  const [ready, setReady] = React.useState(false);
  const onReady = React.useCallback(() => setReady(true), []);

  // Done once the film has gone round once (on screen: it waits for it).
  React.useEffect(() => {
    if (watched || !active || !ready) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => {
        setWatched(true);
        block.save(true);
      },
      still ? 600 : PERIOD * 1000,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watched, active, ready]);

  React.useEffect(() => {
    if (!active || result) return;
    if (watched) {
      complete({ score: 100, tries: 0, revealed: false });
    } else {
      setFooter({ tone: "neutral", message: "Watch the traffic keep left." });
    }
  }, [active, result, watched, complete, setFooter]);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <SceneStage
        label="A two-way country road. Your car waits behind a slow lorry while a matatu comes the other way in its own half, then pulls out once the road ahead is clear, passes and comes back to the left. A boda keeps to the left edge and pulls in at a stage."
        shot={SHOT}
        ground={GROUND}
        cast={CAST}
        standing={SIDE}
        moments={MOMENTS}
        playback={{
          key: "keep-left",
          duration: PERIOD,
          loop: true,
          // Everything comes round to where it was: no rest, no dip.
          seamless: true,
        }}
        cue={null}
        done={active && watched}
        onReady={onReady}
        extras={(clock, tier) => (
          <>
            <FollowCamera shot={SHOT} clock={clock} />
            {/* One board a loop (three strips), between the round tree
                and the small one, so the loop has no seam. */}
            <RoadsideBillboards
              every={3 * STRIP}
              at={232}
              from={-700}
              to={2000}
              tier={tier}
            />
          </>
        )}
      />
    </div>
  );
}
