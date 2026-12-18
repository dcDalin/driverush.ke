/**
 * Chapter 5's cabin as a lesson scene (`<CabinTour>`, `<CabinFind>`): the
 * 2014 Corolla made right-hand drive (`npm run build:cockpit`), seen from
 * the driver's seat, parked in the practice yard (`outside.tsx`), drawn in
 * the lesson's one canvas (`world3d/scene-host.tsx`) with its own light.
 *
 * - The camera stands at the driver's eyes and frames the block's shot
 *   (`CABIN_SHOTS`), gliding to the next when the block asks; a drag looks
 *   about from there, within a head's turn (sideways only on a phone, so
 *   the page still scrolls), and a new shot looks straight again.
 * - The controls work (`cabin-controls.tsx`, `made-parts.tsx`): the block
 *   holds them and the car shows them.
 * - Each part the block pins is projected onto the canvas every frame
 *   (`pinsAt`), so the block's DOM pins follow the car as the camera moves.
 * - A tapped part is the named pivot above what was hit (`taps` in
 *   `parts.ts`); a drag is never a tap.
 *
 * The same pieces as `/tools/cabin`, which is where to look at a change.
 */
import type { ThreeEvent } from "@react-three/fiber";
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import type { BoardTier } from "~/lib/board/quality";
import { sponsorShown } from "~/lib/board/sponsor-visit";
import { CABIN_FILES } from "~/lib/lesson/cabin/cabin-files.gen";
import { playCabin } from "~/lib/lesson/cabin/cabin-sounds";
import type { Controls } from "~/lib/lesson/cabin/controls";
import { cabinLook } from "~/lib/lesson/cabin/livery";
import { aimMirrors } from "~/lib/lesson/cabin/mirrors";
import {
  CABIN_SHOTS,
  type CabinPart,
  type CabinShotName,
  partForNode,
  type Vec3,
} from "~/lib/lesson/cabin/parts";
import { useAnyModel } from "~/lib/three/use-model";

import { liveryDecided } from "../world3d/livery";
import { type LessonAdPlace, useLessonSceneAd } from "../world3d/scene-ad";
import { CabinControlsView } from "./cabin-controls";
import { CabinLivery } from "./car-livery";
import { LiveMirrors } from "./live-mirrors";
import { ManualParts } from "./made-parts";
import { CabinOutside } from "./outside";

/** Where a pin stands on the canvas: 0 to 1 across and down, and in front. */
export type PinAt = { x: number; y: number; front: boolean };

/** How far a drag may turn the head from the shot (radians). */
const LOOK = { yaw: 0.75, pitch: 0.45 };
/** How far the pointer may move and still be a tap (px). */
const TAP_SLOP = 8;
/** How quickly the camera glides to a new shot (higher is quicker). */
const GLIDE = 4.5;
/** The cabin's near and far planes: a stalk is a hand's length away. */
const NEAR = 0.02;
const FAR = 300;
/** Only the near billboard carries an ad here. */
const BILLBOARD: readonly LessonAdPlace[] = ["billboard"];

export function CabinWorld({
  tier,
  shot,
  controls,
  warnBrake = false,
  pins,
  pinsAt,
  taps,
  onTap,
  sound,
}: {
  tier: BoardTier;
  shot: CabinShotName;
  controls: Controls;
  /** The brake warning light lit. */
  warnBrake?: boolean;
  /** The parts whose pins the block draws. */
  pins: readonly CabinPart[];
  /** Written every frame: where each pinned part is on the canvas. */
  pinsAt: React.RefObject<Map<string, PinAt>>;
  /** The parts that answer a tap, and what is said when one is tapped. */
  taps: readonly CabinPart[];
  onTap?: (part: CabinPart) => void;
  sound: boolean;
}) {
  const gltf = useAnyModel(CABIN_FILES[tier]);
  const school = React.use(liveryDecided());
  const ad = useLessonSceneAd(BILLBOARD);
  const billboardAd = ad?.slot === "billboard" ? ad.promo : null;
  const look = React.useMemo(
    () => cabinLook({ school, ad: null, tier }),
    [school, tier],
  );
  React.useEffect(() => {
    if (billboardAd) {
      analytics.promoShown({ promo: billboardAd.slug, place: "billboard" });
    } else if (school) {
      sponsorShown(school, "billboard");
    }
  }, [billboardAd, school]);

  const scene = React.useMemo(() => {
    const scene = gltf.scene.clone(true);
    scene.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    aimMirrors(
      scene,
      (scene.children[0]?.userData.eye ?? [0.36, 1.13, 0.03]) as Vec3 as [
        number,
        number,
        number,
      ],
    );
    // A manual car: the made lever and clutch, not the CVT's selector.
    const selector = scene.getObjectByName("selector");
    if (selector) selector.visible = false;
    scene.updateWorldMatrix(true, true);
    return scene;
  }, [gltf.scene]);
  const eye = React.useMemo(
    () =>
      new THREE.Vector3(
        ...((scene.children[0]?.userData.eye ?? [0.4, 1.1, 0]) as [
          number,
          number,
          number,
        ]),
      ),
    [scene],
  );

  // Where each pin stands in the car, worked out once.
  const points = React.useMemo(
    () => new Map(pins.map((p) => [p.id, pinPoint(scene, p)] as const)),
    [scene, pins],
  );

  const tapped = React.useCallback(
    (node: string, e: ThreeEvent<MouseEvent>) => {
      if (e.delta > TAP_SLOP) return;
      const part = partForNode(node, taps);
      if (!part) return;
      e.stopPropagation();
      onTap?.(part);
    },
    [taps, onTap],
  );
  const tappable = React.useMemo(
    () => new Set(taps.flatMap((p) => p.taps)),
    [taps],
  );
  const anchors = React.useMemo(() => {
    const at = (name: string) =>
      scene.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()) ??
      null;
    return { lever: at("anchor_gate"), clutch: at("anchor_clutch") };
  }, [scene]);

  const shotSpec = CABIN_SHOTS[shot];
  return (
    <>
      <CabinCamera eye={eye} shot={shotSpec} />
      <PinTracker points={points} out={pinsAt} />
      <CabinOutside school={school} ad={billboardAd} tier={tier} />
      <primitive
        object={scene}
        dispose={null}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          let o: THREE.Object3D | null = e.object;
          while (o && !tappable.has(o.name)) o = o.parent;
          if (o) tapped(o.name, e);
        }}
      />
      <CabinLivery scene={scene} look={look} tier={tier} />
      <CabinControlsView
        scene={scene}
        controls={controls}
        dusk={false}
        warnBrake={warnBrake}
        onFlash={(on) => {
          if (sound) playCabin(on ? "tick" : "tock");
        }}
      />
      <group
        onClick={(e: ThreeEvent<MouseEvent>) => {
          // The made lever or clutch: whichever anchor the hit is nearer.
          const { lever, clutch } = anchors;
          if (!lever || !clutch) return;
          const node =
            e.point.distanceTo(lever) < e.point.distanceTo(clutch)
              ? "made:lever"
              : "made:clutch";
          tapped(node, e);
        }}
      >
        <ManualParts
          scene={scene}
          materials={gltf.materials}
          gear={controls.gear}
          clutch={controls.pedals.clutch}
        />
      </group>
      {tier === "high" ? <LiveMirrors scene={scene} /> : null}
      {"lamp" in shotSpec && shotSpec.lamp ? (
        // The footwell is dark under the dash: a soft lamp at the knees.
        <pointLight
          position={[eye.x, eye.y - 0.45, eye.z - 0.55]}
          intensity={0.6}
          distance={1.2}
          decay={1.2}
        />
      ) : null}
    </>
  );
}

/** Where a part's pin stands, in the car. */
function pinPoint(scene: THREE.Object3D, part: CabinPart): THREE.Vector3 {
  const at = new THREE.Vector3();
  const node =
    part.node === "screen"
      ? findByMaterial(scene, "smal_screen")
      : scene.getObjectByName(part.node);
  if (node) {
    if (part.pin === "pivot") node.getWorldPosition(at);
    else new THREE.Box3().setFromObject(node).getCenter(at);
  }
  if (part.offset) at.add(new THREE.Vector3(...part.offset));
  return at;
}

function findByMaterial(
  scene: THREE.Object3D,
  material: string,
): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  scene.traverse((o) => {
    if (
      !found &&
      o instanceof THREE.Mesh &&
      !Array.isArray(o.material) &&
      o.material.name === material
    ) {
      found = o;
    }
  });
  return found;
}

/** Each pin's place on the canvas, every frame, for the block's DOM pins. */
function PinTracker({
  points,
  out,
}: {
  points: ReadonlyMap<string, THREE.Vector3>;
  out: React.RefObject<Map<string, PinAt>>;
}) {
  const v = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const map = out.current;
    if (!map) return;
    for (const [id, p] of points) {
      v.copy(p).project(camera);
      const at = map.get(id);
      const x = (v.x + 1) / 2;
      const y = (1 - v.y) / 2;
      const front = v.z < 1;
      if (at) {
        at.x = x;
        at.y = y;
        at.front = front;
      } else {
        map.set(id, { x, y, front });
      }
    }
  });
  return null;
}

/**
 * The driver's head: at the eyes plus the shot's offset, looking where the
 * shot looks, gliding when the shot changes (a cut with less motion asked
 * for), turned by a drag within `LOOK`.
 */
function CabinCamera({
  eye,
  shot,
}: {
  eye: THREE.Vector3;
  shot: { from: Vec3; at: Vec3; fov: number };
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const goal = React.useMemo(
    () => ({
      from: eye.clone().add(new THREE.Vector3(...shot.from)),
      at: eye.clone().add(new THREE.Vector3(...shot.at)),
      fov: shot.fov,
    }),
    [eye, shot],
  );
  const now = React.useRef<{
    from: THREE.Vector3;
    at: THREE.Vector3;
    fov: number;
  } | null>(null);
  const head = React.useRef({ yaw: 0, pitch: 0 });
  const reduced = React.useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  // The cabin's own lens while it holds the canvas, and the last scene's
  // put back after.
  React.useLayoutEffect(() => {
    const before = { fov: camera.fov, near: camera.near, far: camera.far };
    camera.near = NEAR;
    camera.far = FAR;
    camera.updateProjectionMatrix();
    return () => {
      Object.assign(camera, before);
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  // A new shot looks straight again; the first is a cut.
  React.useLayoutEffect(() => {
    head.current = { yaw: 0, pitch: 0 };
    if (!now.current || reduced) {
      now.current = {
        from: goal.from.clone(),
        at: goal.at.clone(),
        fov: goal.fov,
      };
    }
    invalidate();
  }, [goal, reduced, invalidate]);

  // A drag turns the head: sideways only on a touch screen (the page keeps
  // its up-and-down scroll).
  React.useEffect(() => {
    const canvas = gl.domElement;
    const touchBefore = canvas.style.touchAction;
    canvas.style.touchAction = "pan-y";
    let last: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.pointerType === "touch" ? 0 : e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      const h = head.current;
      h.yaw = THREE.MathUtils.clamp(h.yaw + dx * 0.005, -LOOK.yaw, LOOK.yaw);
      h.pitch = THREE.MathUtils.clamp(
        h.pitch + dy * 0.004,
        -LOOK.pitch,
        LOOK.pitch,
      );
      invalidate();
    };
    const up = () => {
      last = null;
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      canvas.style.touchAction = touchBefore;
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [gl, invalidate]);

  const dir = React.useMemo(() => new THREE.Vector3(), []);
  const side = React.useMemo(() => new THREE.Vector3(), []);
  const up = React.useMemo(() => new THREE.Vector3(0, 1, 0), []);
  useFrame((_, delta) => {
    const n = now.current;
    if (!n) return;
    const k = 1 - Math.exp(-delta * GLIDE);
    n.from.lerp(goal.from, k);
    n.at.lerp(goal.at, k);
    n.fov += (goal.fov - n.fov) * k;
    // The shot's look, turned by the head.
    dir.copy(n.at).sub(n.from);
    dir.applyAxisAngle(up, -head.current.yaw);
    side.crossVectors(dir, up).normalize();
    dir.applyAxisAngle(side, -head.current.pitch);
    camera.position.copy(n.from);
    camera.lookAt(n.from.x + dir.x, n.from.y + dir.y, n.from.z + dir.z);
    if (Math.abs(camera.fov - n.fov) > 0.01) {
      camera.fov = n.fov;
      camera.updateProjectionMatrix();
    }
    // Still gliding: another frame (the canvas draws on demand when idle).
    if (n.from.distanceToSquared(goal.from) > 1e-8) invalidate();
  });
  return null;
}
