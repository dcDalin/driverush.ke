/**
 * A street scene in 3D (`StreetScene`, played from its baked run): the
 * ground from its layout, its props, and every actor at the clock's
 * moment. `StreetStage` is the block's stage: the canvas, its gate and
 * clock, the flag over the picture.
 */
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { Track } from "~/components/lesson/custom/use-tracks";
import type { BoardTier } from "~/lib/board/quality";
import type { ActorKind } from "~/lib/lesson/sim/drive";
import {
  firstSeen,
  type StreetActor,
  type StreetRun,
  type StreetScene,
} from "~/lib/lesson/street/street";

import { Ball, Boda, type Clock, Person, Vehicle } from "./actors";
import { SceneCamera, type Shot } from "./camera";
import { PEOPLE, type PersonName, type PropName, PROPS } from "./catalog";
import { Prop } from "./props";
import { emptyPose, poseAt, toMetres } from "./sample";
import { groundAt, STREET_BOX, StreetGround } from "./street-ground";
import { useSceneClock } from "./use-scene-clock";
import { WorldCanvas } from "./world-canvas";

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

const SHOT: Shot = {
  box: STREET_BOX,
  tall: 2.2,
  yaw: -16,
  pitch: 36,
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
}: {
  scene: StreetScene;
  play: StreetPlay;
  onClock?: (now: () => number) => void;
  /** Draws the run's flag over the picture once it is due. */
  flagSlot?: (flag: { text: string; delay: number }) => React.ReactNode;
}) {
  const { run } = play;
  const [ready, setReady] = React.useState(false);
  const onReady = React.useCallback(() => setReady(true), []);
  const sightFrom = play.sightFrom ?? 0;
  const seen = React.useMemo(
    () => (play.reveal ? {} : firstSeen(scene, run, sightFrom)),
    [scene, run, play.reveal, sightFrom],
  );
  const tracks = React.useMemo(() => {
    const ids = Object.keys(seen);
    if (ids.length === 0) return run.tracks;
    const out = { ...run.tracks };
    for (const id of ids) {
      const at = seen[id]!;
      const track = run.tracks[id];
      if (track) out[id] = track.map((k) => ({ ...k, o: k.t < at ? 0 : 1 }));
    }
    return out;
  }, [run, seen]);
  const clock = useSceneClock({
    duration: run.seconds,
    run: play.key,
    startAt: play.startAt ?? 0,
    finished: play.finished ?? false,
    paused: play.paused ?? false,
    ready,
  });
  React.useEffect(() => {
    onClock?.(clock.now);
  });
  const flag =
    ready && !play.quiet && run.flag && !play.paused
      ? {
          text: run.flag.text,
          delay: play.finished
            ? 0
            : Math.max(
                0,
                Math.round((run.flag.at - (play.startAt ?? 0)) * 1000),
              ),
        }
      : null;
  const live = ready && !play.finished && !play.paused;
  return (
    <div className="scene-frame relative overflow-hidden rounded-soft border border-line">
      <WorldCanvas
        label={scene.label}
        light={scene.light === "dusk" ? "dusk" : "day"}
        live={live}
        onReady={onReady}
        className="aspect-[4/3] w-full sm:aspect-[16/9]"
      >
        {(tier) => (
          <StreetWorld
            scene={scene}
            tracks={tracks}
            poses={run.poses}
            clock={clock}
            tier={tier}
            marked={play.marked}
          />
        )}
      </WorldCanvas>
      {flag && flagSlot ? (
        <React.Fragment key={play.key}>{flagSlot(flag)}</React.Fragment>
      ) : null}
    </div>
  );
}

export function StreetWorld({
  scene,
  tracks,
  poses,
  clock,
  tier,
  marked,
}: {
  scene: StreetScene;
  tracks: Record<string, Track>;
  poses?: Record<string, number[]>;
  clock: Clock;
  tier: BoardTier;
  marked?: readonly string[];
}) {
  const layout = scene.layout;
  const ground = React.useCallback(
    (x: number, z: number) => groundAt(x, z, layout),
    [layout],
  );
  return (
    <>
      <SceneCamera shot={SHOT} />
      <StreetGround layout={layout} />
      {(scene.props ?? []).map((p, i) => (
        <StreetProp
          key={`${p.name}-${i}`}
          prop={p}
          tier={tier}
          clock={clock}
          ground={ground}
        />
      ))}
      {scene.actors.map((actor) => {
        const track = tracks[actor.id];
        if (!track || track.length === 0) return null;
        return (
          <React.Fragment key={actor.id}>
            <StreetActorView
              actor={actor}
              track={track}
              pose={poses?.[actor.id]}
              clock={clock}
              tier={tier}
              ground={ground}
            />
            {marked?.includes(actor.id) ? (
              <Marker track={track} clock={clock} kind={actor.kind} />
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
}

function StreetActorView({
  actor,
  track,
  pose,
  clock,
  tier,
  ground,
}: {
  actor: StreetActor;
  track: Track;
  pose?: readonly number[];
  clock: Clock;
  tier: BoardTier;
  ground: (x: number, z: number) => number;
}) {
  const look = actor.look;
  if ("vehicle" in look) {
    return (
      <Vehicle
        name={look.vehicle}
        kind={actor.kind}
        track={track}
        pose={pose}
        clock={clock}
        tier={tier}
      />
    );
  }
  if ("boda" in look) {
    return <Boda track={track} pose={pose} clock={clock} tier={tier} />;
  }
  if ("person" in look) {
    return (
      <Person
        name={look.person}
        track={track}
        clock={clock}
        tier={tier}
        ground={ground}
      />
    );
  }
  if ("ball" in look) return <Ball track={track} clock={clock} />;
  return <Cow track={track} clock={clock} />;
}

const STANDING: Partial<Record<string, PersonName>> = {
  "man-stand": "man",
  "woman-stand": "woman",
  "woman2-stand": "woman2",
};

function StreetProp({
  prop,
  tier,
  clock,
  ground,
}: {
  prop: NonNullable<StreetScene["props"]>[number];
  tier: BoardTier;
  clock: Clock;
  ground: (x: number, z: number) => number;
}) {
  const x = toMetres(prop.x);
  const z = toMetres(prop.y);
  const person = STANDING[prop.name];
  const still = React.useMemo<Track>(
    () => [
      { t: 0, x: prop.x, y: prop.y, r: prop.heading ?? 90 },
      { t: 1, x: prop.x, y: prop.y, r: prop.heading ?? 90 },
    ],
    [prop.x, prop.y, prop.heading],
  );
  if (person && person in PEOPLE) {
    return (
      <Person
        name={person}
        track={still}
        clock={clock}
        tier={tier}
        ground={ground}
        standing
      />
    );
  }
  const spec = PROPS[prop.name as PropName];
  if (!spec) return null;
  return (
    <Prop
      spec={spec}
      x={x}
      z={z}
      y={ground(x, z)}
      heading={prop.heading ?? 90}
      tier={tier}
    />
  );
}

/** An amber marker over the one to watch, bobbing gently. */
function Marker({
  track,
  clock,
  kind,
}: {
  track: Track;
  clock: Clock;
  kind: ActorKind;
}) {
  const ref = React.useRef<THREE.Mesh>(null);
  const scratch = React.useRef(emptyPose());
  const above = kind === "lorry" ? 4 : kind === "matatu" ? 3 : 2.6;
  useFrame(({ clock: wall }) => {
    const p = poseAt(track, undefined, clock.now(), scratch.current);
    const m = ref.current;
    if (!m) return;
    m.visible = p.opacity > 0.5;
    m.position.set(p.x, above + Math.sin(wall.elapsedTime * 3) * 0.12, p.z);
    m.rotation.y = wall.elapsedTime * 1.5;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI, 0, 0]}>
      <coneGeometry args={[0.35, 0.7, 4]} />
      <meshStandardMaterial
        color="#ffb224"
        emissive="#ff9900"
        emissiveIntensity={0.6}
        roughness={0.4}
      />
    </mesh>
  );
}

/** A cow (until a free model is in): body, head, legs, walking its track. */
function Cow({ track, clock }: { track: Track; clock: Clock }) {
  const ref = React.useRef<THREE.Group>(null);
  const scratch = React.useRef(emptyPose());
  const hide = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#6b4a2f", roughness: 0.9 }),
    [],
  );
  useFrame(() => {
    const p = poseAt(track, undefined, clock.now(), scratch.current);
    const g = ref.current;
    if (!g) return;
    g.position.set(p.x, 0, p.z);
    g.rotation.y = -p.heading;
  });
  return (
    <group ref={ref}>
      <mesh material={hide} position={[0, 1.05, 0]} castShadow>
        <boxGeometry args={[1.9, 0.75, 0.62]} />
      </mesh>
      <mesh material={hide} position={[1.1, 1.25, 0]} castShadow>
        <boxGeometry args={[0.5, 0.42, 0.36]} />
      </mesh>
      {[
        [0.7, 0.22],
        [0.7, -0.22],
        [-0.7, 0.22],
        [-0.7, -0.22],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} material={hide} position={[x!, 0.35, z!]}>
          <boxGeometry args={[0.14, 0.7, 0.14]} />
        </mesh>
      ))}
    </group>
  );
}
