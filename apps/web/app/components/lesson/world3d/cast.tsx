/**
 * A scene's cast and its standing things, from plain data: who each actor
 * is drawn as (`Look`), their track and the physics' pose; a prop by name at a
 * spot. Every scene block hands its own to `SceneStage` this way.
 */
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import type { ActorKind } from "~/lib/lesson/sim/drive";
import type { Track } from "~/lib/lesson/sim/track";
import type { Look } from "~/lib/lesson/street/street";

import {
  Ball,
  Boda,
  type Clock,
  type Indicator,
  Person,
  SceneMetre,
  Vehicle,
} from "./actors";
import {
  type BuildingName,
  BUILDINGS,
  PEOPLE,
  type PersonName,
  type PropName,
  PROPS,
  type ThingName,
} from "./catalog";
import { Building, Cone, StreetLight } from "./dukas";
import { Tree, type TreeName, Zebu } from "./models";
import { Prop } from "./props";
import { emptyPose, poseAt } from "./sample";
import {
  type AnimalName,
  Livestock,
  MabatiFence,
  WaterTank,
} from "./verge-life";
import { MODEL_FILES } from "./world-assets.gen";

export type CastMember = {
  id: string;
  look: Look;
  kind: ActorKind;
  track: Track;
  /** The physics' pose for each key of the track (`SimResult.poses`). */
  pose?: readonly number[];
  /** Its indicators blinking, by side and seconds of the run. */
  signals?: readonly Indicator[];
};

export type StandingThing = {
  name:
    | ThingName
    | BuildingName
    | "man-stand"
    | "woman-stand"
    | "woman2-stand"
    | "child-stand"
    // The roadside's life (`verge-life.tsx`).
    | AnimalName
    | "water-tank"
    | "mabati"
    | "mabati-rust";
  /** Scene units. */
  x: number;
  y: number;
  /** Degrees on the flat (90 faces you). */
  heading?: number;
};

/** The ground's height at a spot (m), for people on a pavement. */
export type GroundAt = (x: number, z: number) => number;

type CastViewProps = {
  member: CastMember;
  clock: Clock;
  tier: BoardTier;
  ground: GroundAt;
};

/**
 * One of the cast. Memoized: its props are the scene's own (a member of a
 * kept cast, the scene's clock), so the scene re-rendering for a caption or
 * a moment never redraws the cast.
 */
export const CastView = React.memo(function CastView({
  member,
  clock,
  tier,
  ground,
}: CastViewProps) {
  const { look, track, pose, kind } = member;
  if ("vehicle" in look) {
    return (
      <Vehicle
        name={look.vehicle}
        kind={kind}
        track={track}
        pose={pose}
        clock={clock}
        tier={tier}
        signals={member.signals}
        who={member.id}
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
  return MODEL_FILES.zebu ? (
    <Zebu track={track} clock={clock} />
  ) : (
    <Cow track={track} clock={clock} />
  );
});

/** A scene's tree, as the free models draw it: Kenyan roadside kinds. */
const TREE_OF: Partial<Record<string, TreeName>> = {
  "tree-large": "acacia",
  "tree-round": "fruit-tree",
  "tree-oak": "fruit-tree",
  "tree-small": "locust",
  "tree-palm": "locust",
  bush: "bush",
  // A field's edge in Kenya is a cypress hedge more often than a fence.
  fence: "hedge-cypress",
};

const STANDING: Partial<Record<StandingThing["name"], PersonName>> = {
  "man-stand": "man",
  "woman-stand": "woman",
  "woman2-stand": "woman2",
  "child-stand": "child",
};

type StandingViewProps = {
  thing: StandingThing;
  tier: BoardTier;
  clock: Clock;
  ground: GroundAt;
};

/**
 * Something standing at the roadside. Memoized on what it is and where, as
 * callers often make the `thing` afresh on every render.
 */
export const StandingView = React.memo(StandingViewOf, (was, now) => {
  return (
    was.tier === now.tier &&
    was.clock === now.clock &&
    was.ground === now.ground &&
    was.thing.name === now.thing.name &&
    was.thing.x === now.thing.x &&
    was.thing.y === now.thing.y &&
    was.thing.heading === now.thing.heading
  );
});

function StandingViewOf({ thing, tier, clock, ground }: StandingViewProps) {
  const metre = React.useContext(SceneMetre);
  const x = thing.x / metre;
  const z = thing.y / metre;
  const person = STANDING[thing.name];
  const still = React.useMemo<Track>(
    () => [
      { t: 0, x: thing.x, y: thing.y, r: thing.heading ?? 90 },
      { t: 1, x: thing.x, y: thing.y, r: thing.heading ?? 90 },
    ],
    [thing.x, thing.y, thing.heading],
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
  if (
    thing.name === "goat" ||
    thing.name === "chicken" ||
    thing.name === "donkey"
  ) {
    return (
      <Livestock
        name={thing.name}
        x={x}
        z={z}
        y={ground(x, z)}
        heading={((90 - (thing.heading ?? 90)) * Math.PI) / 180}
        tier={tier}
      />
    );
  }
  if (thing.name === "water-tank") {
    return <WaterTank x={x} z={z} y={ground(x, z)} tier={tier} />;
  }
  if (thing.name === "mabati" || thing.name === "mabati-rust") {
    return (
      <MabatiFence
        x={x}
        z={z}
        length={8}
        turn={((90 - (thing.heading ?? 90)) * Math.PI) / 180}
        rust={thing.name === "mabati-rust"}
        tier={tier}
      />
    );
  }
  if (thing.name === "cone") {
    return <Cone position={[x, ground(x, z), z]} />;
  }
  if (thing.name === "lamp") {
    // Its arm reaches over the road: toward the far side from the near
    // pavement, toward you from the far one.
    const toward = thing.y > 85 ? Math.PI : 0;
    return (
      <StreetLight
        position={[x, ground(x, z), z]}
        rotation={toward}
        tier={tier}
      />
    );
  }
  if (
    thing.name.startsWith("tree-") ||
    thing.name === "bush" ||
    thing.name === "fence"
  ) {
    const kind = TREE_OF[thing.name] ?? "locust";
    return (
      <Tree
        name={kind}
        x={x}
        z={z}
        y={ground(x, z)}
        turn={(Math.round(thing.x * 13 + thing.y) % 628) / 100}
        tier={tier}
      />
    );
  }
  if (thing.name in BUILDINGS) {
    return (
      <Building
        kind={BUILDINGS[thing.name as BuildingName]}
        seed={Math.round(thing.x * 31 + thing.y * 7)}
        position={[x, 0, z]}
        rotation={((90 - (thing.heading ?? 90)) * Math.PI) / 180}
        tier={tier}
      />
    );
  }
  const spec = PROPS[thing.name as PropName];
  if (!spec) return null;
  return (
    <Prop
      spec={spec}
      x={x}
      z={z}
      y={ground(x, z)}
      heading={thing.heading ?? 90}
      tier={tier}
    />
  );
}

/** An amber marker over the one to watch, bobbing gently. */
export function Marker({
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
  const metre = React.useContext(SceneMetre);
  const above = kind === "lorry" ? 4 : kind === "matatu" ? 3 : 2.6;
  useFrame(({ clock: wall }) => {
    const p = poseAt(track, undefined, clock.now(), scratch.current, metre);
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
  const metre = React.useContext(SceneMetre);
  const hide = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#6b4a2f", roughness: 0.9 }),
    [],
  );
  useFrame(() => {
    const p = poseAt(track, undefined, clock.now(), scratch.current, metre);
    const g = ref.current;
    if (!g) return;
    g.visible = p.opacity > 0.5;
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
