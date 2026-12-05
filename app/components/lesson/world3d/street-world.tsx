/**
 * A street scene in 3D (`StreetScene`, its run played live) on the shared
 * stage (`SceneStage`): the street's own ground from its layout, its props,
 * and its cast at the clock's moment.
 */
import * as React from "react";
import { useLocation } from "react-router";

import type { LiveRun } from "~/lib/lesson/sim/live-run";
import {
  sightViews,
  signalsFor,
  STREET,
  type StreetScene,
} from "~/lib/lesson/street/street";

import {
  BrandBillboard,
  CLEAR_OF_JUNCTIONS,
  FACES_TRAFFIC,
  useBillboardAd,
} from "./brand-billboard";
import type { Shot } from "./camera";
import type { CastMember, StandingThing } from "./cast";
import {
  type BuildingName,
  BUILDINGS,
  STANDING_HEIGHT,
  type ThingName,
} from "./catalog";
import { LessonAdPlaces, placesForBuildings } from "./scene-ad";
import type { SceneAsk } from "./scene-cue";
import { SceneStage } from "./scene-stage";
import { groundAt, STREET_BOX, StreetGround } from "./street-ground";
import type { TeachMoment } from "./teach";
import { useRunVersion } from "./use-run";

export type StreetPlay = {
  /** The run, played live on the stage. */
  run: LiveRun;
  /** Restart whenever this changes. */
  key: string;
  /** The physics starts afresh when this changes (left out, `key`). */
  runKey?: string;
  /** How long the picture plays (left out, the run's): a step that holds partway. */
  duration?: number;
  /** Which run this is (an outcome's name, `null` the story): its signals. */
  outcome?: string | null;
  /** Seconds into the run to start from. */
  startAt?: number;
  /** Where Watch again and the done loop start (the whole story). */
  loopFrom?: number;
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

/**
 * Whether a street scene has a billboard: only a main road through a
 * trading centre (a duka or a block stands in it), and about half of
 * those, the same ones every time (by the scene's own words). A street of
 * houses has none; nor does every town street in real life.
 */
export function streetHasBillboard(
  label: string,
  kinds: readonly string[],
): boolean {
  if (!kinds.some((k) => k !== "house")) return false;
  let h = 0;
  for (let i = 0; i < label.length; i += 1) {
    h = (h * 31 + label.charCodeAt(i)) >>> 0;
  }
  return h % 2 === 0;
}

/** Where the billboard stands (units): 6 m behind the far pavement's back edge. */
const HOARDING_Y = STREET.pavement.far - 3 * STREET.metre - 30;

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
  cue,
  done,
  teach,
}: {
  scene: StreetScene;
  play: StreetPlay;
  onClock?: (now: () => number) => void;
  /** Its still picture or film, for a phone that cannot draw it. */
  stills?: { poster?: string; video?: string };
  onReady?: () => void;
  /** What the learner should do now (`SceneStage`'s `cue`). */
  cue?: SceneAsk | null;
  /** The learner is done: replay the lesson and nudge on (`SceneStage`). */
  done?: boolean;
  /** Whether its moments and guides teach now (`SceneStage`). */
  teach?: boolean;
  /** Draws the run's flag over the picture once it is due. */
  flagSlot?: (flag: { text: string; delay: number }) => React.ReactNode;
}) {
  const { run } = play;
  // Heard when someone hidden comes into sight, or the run says something.
  const version = useRunVersion(run);
  const sightFrom = play.sightFrom ?? 0;
  const hidden = React.useMemo(
    () => (play.reveal ? {} : sightViews(scene, run, sightFrom)),
    [scene, run, play.reveal, sightFrom],
  );
  const signals = React.useMemo(
    () => signalsFor(scene, play.outcome ?? null),
    [scene, play.outcome],
  );
  const cast = React.useMemo<CastMember[]>(
    () =>
      scene.actors.flatMap((actor) => {
        const track = hidden[actor.id] ?? run.tracks[actor.id];
        if (!track) return [];
        return [
          {
            id: actor.id,
            look: actor.look,
            kind: actor.kind,
            track,
            pose: run.poses[actor.id],
            signals: signals[actor.id],
          },
        ];
      }),
    [scene, run, hidden, signals],
  );
  const moments = React.useMemo(
    () => momentsOf(scene, run),
    // A new note or flag on the run is a new moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene, run, version],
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
  // A billboard stands where Kenyan ones do (owner, 2026-12-05: "don't
  // overdo it, realism is of utmost importance"): on a main road through a
  // trading centre (a duka or a block in the scene), and not on every one
  // (`streetHasBillboard`). It carries a free learner's paid ad when the
  // visit's ad touch is the billboard, else the visit's school, else
  // DriveRush (`brand-billboard.tsx`). Where this street has room for the
  // visit's ad: its billboard if it has one, a duka's board if it has one.
  const kinds = React.useMemo(
    () =>
      standing.flatMap((p) =>
        p.name in BUILDINGS ? [BUILDINGS[p.name as BuildingName]] : [],
      ),
    [standing],
  );
  const hasBoard = streetHasBillboard(scene.label, kinds);
  const adPlaces = React.useMemo(
    () => placesForBuildings(kinds, hasBoard),
    [kinds, hasBoard],
  );
  const ad = useBillboardAd(adPlaces);
  const hoarding = React.useMemo(() => {
    const far = (scene.props ?? []).filter((p) => p.y < STREET.road.top);
    // Clear of a side road's mouth (`CLEAR_OF_JUNCTIONS`).
    const side = scene.layout?.sideRoad;
    const clear = (x: number) =>
      !side ||
      Math.abs(x - side.x) > side.width / 2 + CLEAR_OF_JUNCTIONS * STREET.metre;
    let best = { x: 0, room: -1 };
    for (const x of [-10, 70, 150, 230, 310, 380].filter(clear)) {
      const room = Math.min(...far.map((p) => Math.abs(p.x - x)), 999);
      if (room > best.room) best = { x, room };
    }
    return { x: best.x / STREET.metre, z: HOARDING_Y / STREET.metre };
  }, [scene.props]);
  const { pathname } = useLocation();
  return (
    <LessonAdPlaces value={adPlaces}>
      <SceneStage
        extras={
          hasBoard
            ? (_clock, tier) => (
                <BrandBillboard
                  ad={ad}
                  x={hoarding.x}
                  z={hoarding.z}
                  // On a plot behind the far shops, facing the traffic
                  // coming along your lane.
                  turn={FACES_TRAFFIC}
                  tier={tier}
                  lesson={pathname}
                />
              )
            : undefined
        }
        label={scene.label}
        light={scene.light === "dusk" ? "dusk" : "day"}
        shot={SHOT}
        ground={ground}
        cast={cast}
        standing={standing}
        marked={play.marked}
        run={run}
        runKey={play.runKey}
        playback={{
          key: play.key,
          duration: play.duration ?? run.seconds,
          startAt: play.startAt,
          loopFrom: play.loopFrom,
          finished: play.finished,
          paused: play.paused,
        }}
        onClock={onClock}
        flag={play.quiet ? null : undefined}
        flagSlot={flagSlot}
        stills={stills}
        onReady={onReady}
        cue={cue}
        done={done}
        teach={teach}
        moments={moments}
        guides={scene.teach?.guides}
      />
    </LessonAdPlaces>
  );
}

/** What an actor is called in a coach mark. */
function nameOf(look: StreetScene["actors"][number]["look"]): string {
  if ("vehicle" in look) {
    return look.vehicle === "you"
      ? "you"
      : look.vehicle === "matatu"
        ? "the matatu"
        : look.vehicle === "lorry"
          ? "the lorry"
          : "this car";
  }
  if ("boda" in look) return "the boda";
  if ("person" in look)
    return look.person === "child" ? "the child" : "this person";
  if ("ball" in look) return "the ball";
  return "the cattle";
}

/**
 * A street scene's teaching moments, from what it already says: the
 * hazard's window opening, someone hidden coming into sight, the moment a
 * crash or near miss happens (as the run finds them, or as the last whole
 * take did), and who the scene marks to watch.
 */
export function momentsOf(scene: StreetScene, run: LiveRun): TeachMoment[] {
  // A teacher wrote this scene's moments: those, as written.
  if (scene.teach) {
    return [...scene.teach.moments].sort((a, b) => a.at - b.at);
  }
  const out: TeachMoment[] = [];
  const byId = new Map(scene.actors.map((a) => [a.id, a]));
  if (scene.hazard) {
    const who = byId.get(scene.hazard.actor);
    out.push({
      at: scene.hazard.from + 0.15,
      actor: scene.hazard.actor,
      text: who ? `Hazard: ${nameOf(who.look)}` : "The hazard",
    });
  }
  for (const [note, at] of Object.entries(run.knownNotes())) {
    if (!note.startsWith("seen:") || at >= run.seconds - 0.2) continue;
    out.push({ at, actor: note.slice(5), text: "Hidden until now" });
  }
  const flag = run.knownFlag();
  if (flag) {
    const who =
      scene.actors.find((a) => a.mark) ??
      (scene.hazard ? byId.get(scene.hazard.actor) : undefined);
    out.push({
      at: Math.max(0, flag.at - 0.25),
      actor: who?.id ?? "you",
      text: flag.text,
    });
  }
  if (!out.length) {
    const marked = scene.actors.find((a) => a.mark);
    if (marked) {
      out.push({
        at: Math.min(run.seconds, (scene.freeze ?? 0) + 0.4),
        actor: marked.id,
        text: `Watch ${nameOf(marked.look)}`,
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
