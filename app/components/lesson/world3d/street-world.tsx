/**
 * A street scene in 3D (`StreetScene`, played from its baked run) on the
 * shared stage (`SceneStage`): the street's own ground from its layout,
 * its props, and its cast at the clock's moment.
 */
import * as React from "react";

import {
  firstSeen,
  STREET,
  type StreetRun,
  type StreetScene,
} from "~/lib/lesson/street/street";

import type { Shot } from "./camera";
import type { CastMember, StandingThing } from "./cast";
import { BUILDINGS, STANDING_HEIGHT, type ThingName } from "./catalog";
import { SceneStage } from "./scene-stage";
import { groundAt, STREET_BOX, StreetGround } from "./street-ground";

export type StreetPlay = {
  run: StreetRun;
  /** Restart whenever this changes. */
  key: string;
  /** Seconds into the run to start from. */
  startAt?: number;
  /** Show the end, without the journey. */
  finished?: boolean;
  paused?: boolean;
  /** Mark these actors (the one to watch). */
  marked?: readonly string[];
  /** Hold the flag back: the story's own words are for after the answer. */
  quiet?: boolean;
  /** Show the scene's `hidden` actors from the start (the answer's replay). */
  reveal?: boolean;
  /** Look for the hidden ones from this moment on (a clip's lead-in). */
  sightFrom?: number;
};

/** Where a far-side building's middle stands (units): its front 2 m behind the pavement. */
const BUILDING_Y = STREET.pavement.far - (2 + 3) * STREET.metre;

const SHOT: Shot = {
  box: STREET_BOX,
  tall: 2.2,
  yaw: -16,
  pitch: 30,
  trim: 0.16,
};

/**
 * The street and everything on it, for one run. `onClock` hands back a
 * function that says how far into the run the picture is (seconds): the
 * picture's own clock, which stands until the scene is on screen.
 */
export function StreetStage({
  scene,
  play,
  onClock,
  flagSlot,
  stills,
  onReady,
}: {
  scene: StreetScene;
  play: StreetPlay;
  onClock?: (now: () => number) => void;
  /** Its still picture or film, for a phone that cannot draw it. */
  stills?: { poster?: string; video?: string };
  onReady?: () => void;
  /** Draws the run's flag over the picture once it is due. */
  flagSlot?: (flag: { text: string; delay: number }) => React.ReactNode;
}) {
  const { run } = play;
  const sightFrom = play.sightFrom ?? 0;
  const seen = React.useMemo(
    () => (play.reveal ? {} : firstSeen(scene, run, sightFrom)),
    [scene, run, play.reveal, sightFrom],
  );
  const cast = React.useMemo<CastMember[]>(
    () =>
      scene.actors.flatMap((actor) => {
        let track = run.tracks[actor.id];
        if (!track) return [];
        const at = seen[actor.id];
        if (at !== undefined) {
          track = track.map((k) => ({ ...k, o: k.t < at ? 0 : 1 }));
        }
        return [
          {
            id: actor.id,
            look: actor.look,
            kind: actor.kind,
            track,
            pose: run.poses?.[actor.id],
          },
        ];
      }),
    [scene, run, seen],
  );
  const ground = React.useMemo(
    () => ({
      draw: <StreetGround layout={scene.layout} />,
      at: (x: number, z: number) => groundAt(x, z, scene.layout),
    }),
    [scene.layout],
  );
  // Tall things on your side of the road would stand between the camera
  // and the road: only low ones (people, bushes, lamps) are kept there.
  const standing = React.useMemo(
    () =>
      ((scene.props ?? []) as readonly StandingThing[])
        .filter(
          (p) =>
            p.y <= STREET.road.bottom ||
            (p.name in STANDING_HEIGHT &&
              (STANDING_HEIGHT[p.name as ThingName] <= 2.5 ||
                p.name === "lamp")) ||
            p.name.endsWith("-stand"),
        )
        // A building on the far side stands back, its verandah to the
        // pavement's back edge.
        .map((p) =>
          p.name in BUILDINGS && p.y < STREET.road.top
            ? { ...p, y: BUILDING_Y, heading: 90 }
            : p,
        ),
    [scene.props],
  );
  return (
    <SceneStage
      label={scene.label}
      light={scene.light === "dusk" ? "dusk" : "day"}
      shot={SHOT}
      ground={ground}
      cast={cast}
      standing={standing}
      marked={play.marked}
      playback={{
        key: play.key,
        duration: run.seconds,
        startAt: play.startAt,
        finished: play.finished,
        paused: play.paused,
      }}
      onClock={onClock}
      flag={play.quiet ? null : run.flag}
      flagSlot={flagSlot}
      stills={stills}
      onReady={onReady}
    />
  );
}
