/**
 * `/tools/cabin`: the car's cabin for theory chapter 5
 * (`npm run build:cockpit`), seen from the driver's seat, to look over
 * before it goes into the lessons and to photograph for the owner.
 *
 * `?tier=low` shows the low tier's file, `?view=` one of `VIEWS`, `?box=`
 * the gearbox, `?school=` / `?promo=` the near hoarding outside. Drag to
 * look about. `window.cabinReady` turns true once the cabin is drawn.
 *
 * Internal: noindex, outside the tools layout.
 */
import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent, useThree } from "@react-three/fiber";
import * as React from "react";
import { useSearchParams } from "react-router";
import * as THREE from "three";
import { MeshBasicMaterial } from "three";

import { CabinControlsView } from "~/components/lesson/cabin/cabin-controls";
import { CabinLivery } from "~/components/lesson/cabin/car-livery";
import { CabinControlsPanel } from "~/components/lesson/cabin/controls-panel";
import { LiveMirrors } from "~/components/lesson/cabin/live-mirrors";
import {
  type Gearbox,
  ManualParts,
} from "~/components/lesson/cabin/made-parts";
import { CabinOutside } from "~/components/lesson/cabin/outside";
import type { BoardTier } from "~/lib/board/quality";
import { useCatalog } from "~/lib/board/school-catalog";
import { CABIN_FILES } from "~/lib/lesson/cabin/cabin-files.gen";
import { playCabin } from "~/lib/lesson/cabin/cabin-sounds";
import {
  AUTO_GEARS,
  type Controls,
  type Move,
  move,
  type Outcome,
  REFUSALS,
  startingControls,
} from "~/lib/lesson/cabin/controls";
import { type CabinLook, cabinLook } from "~/lib/lesson/cabin/livery";
import { aimMirrors } from "~/lib/lesson/cabin/mirrors";
import { usePromos } from "~/lib/promos/store";
import { useAnyModel } from "~/lib/three/use-model";

import type { Route } from "./+types/cabin-tool";

export function meta(_: Route.MetaArgs) {
  return [{ title: "Cabin | Tools" }, { name: "robots", content: "noindex" }];
}

type Vec = [number, number, number];

/** Where to look from and at, as offsets from the driver's eyes. */
const VIEWS: Record<string, { from: Vec; at: Vec; fov: number }> = {
  seat: { from: [0, 0, 0], at: [0, -0.1, -1], fov: 70 },
  lab: { from: [0, 0, 0], at: [-0.1, -0.3, -0.8], fov: 64 },
  // Out of the car, walking round it (drag to go round).
  outside: { from: [-4, -0.45, -4.6], at: [-0.36, -0.55, 0], fov: 45 },
  behind: { from: [3.3, -0.35, 4.9], at: [-0.36, -0.55, 0], fov: 45 },
  cluster: { from: [0, 0, 0], at: [0, -0.25, -0.8], fov: 40 },
  footwell: { from: [0.02, -0.5, -0.33], at: [0, -0.68, -0.95], fov: 72 },
  console: { from: [0, 0, 0], at: [-0.4, -0.45, -0.5], fov: 55 },
  belt: { from: [0, 0, 0], at: [0.6, -0.2, 0.25], fov: 70 },
  mirrors: { from: [0, 0, 0], at: [-0.36, 0.02, -0.45], fov: 60 },
  passenger: { from: [-0.8, 0.05, 0.1], at: [0.1, -0.25, -0.8], fov: 65 },
  above: { from: [0.15, 0.9, 1.4], at: [-0.1, -0.5, -0.6], fov: 55 },
};

/** The window the photographing script reads: `cabinReady` once drawn. */
const flag = () => window as Window & { cabinReady?: boolean };

export default function CabinTool() {
  const [params, setParams] = useSearchParams();
  const tier = params.get("tier") === "low" ? "low" : "high";
  const view = VIEWS[params.get("view") ?? ""] ? params.get("view")! : "seat";
  // `?from=x,y,z&at=x,y,z` (offsets from the eyes) frames any view, and
  // `?tint=<node>` paints one part red, to find what is what.
  const vec = (key: string) =>
    params.get(key)?.split(",").map(Number) as Vec | undefined;
  const custom = { from: vec("from"), at: vec("at") };
  const tint = params.get("tint") ?? undefined;
  const gearbox: Gearbox =
    params.get("box") === "automatic" ? "automatic" : "manual";
  // The near hoarding: `?promo=<slug>` a promotion's billboard, else
  // `?school=<id>` (default the first sponsoring school); `?school=none`
  // for neither.
  const schools = useCatalog();
  const promos = usePromos();
  const schoolId = params.get("school");
  const school =
    schoolId === "none"
      ? null
      : (schools.find((s) => s.id === schoolId) ??
        schools.find((s) => s.live) ??
        null);
  const ad = promos.find((p) => p.slug === params.get("promo")) ?? null;
  const look = React.useMemo(
    () => cabinLook({ school, ad, tier }),
    [school, ad, tier],
  );
  // The labs: the controls, worked from the panel or by tapping the parts.
  const dusk = params.get("dusk") === "1";
  const [controls, setControls] = React.useState(() =>
    startingControls(gearbox),
  );
  const [said, setSaid] = React.useState<string | null>(null);
  React.useEffect(() => {
    setControls(startingControls(gearbox));
    setSaid(null);
  }, [gearbox]);
  // Worked against the controls as they are now, outside any updater (an
  // updater may run twice; a sound must not).
  const current = React.useRef(controls);
  current.current = controls;
  const work = React.useCallback((m: Move) => {
    const before = current.current;
    const { controls: next, outcome } = move(before, m);
    current.current = next;
    soundFor(m, outcome, before.gearbox);
    setSaid(outcome.kind === "refused" ? REFUSALS[outcome.why] : null);
    setControls(next);
  }, []);
  const set = (key: string, value: string) =>
    setParams((p) => {
      p.set(key, value);
      return p;
    });
  return (
    <main className="fixed inset-0 bg-black">
      <Canvas
        key={`${tier}-${view}-${params.get("from")}-${params.get("at")}-${tint}-${gearbox}-${school?.id}-${ad?.slug}-${params.get("fov")}`}
        camera={{
          fov: Number(params.get("fov")) || VIEWS[view]!.fov,
          near: 0.02,
          far: 200,
        }}
        dpr={[1, 2]}
        shadows={tier === "high"}
        gl={{ preserveDrawingBuffer: true }}
      >
        <React.Suspense fallback={null}>
          <CabinOutside school={school} ad={ad} tier={tier} dusk={dusk} />
        </React.Suspense>
        <React.Suspense fallback={null}>
          <Cabin
            src={CABIN_FILES[tier]}
            view={view}
            custom={custom}
            tint={tint}
            gearbox={gearbox}
            liveMirrors={tier === "high"}
            controls={controls}
            dusk={dusk}
            look={look}
            tier={tier}
            onPart={(part, up) => work(...partMoves(part, up, controls))}
          />
        </React.Suspense>
      </Canvas>
      <nav className="absolute top-2 left-2 flex flex-wrap gap-1 text-xs">
        {Object.keys(VIEWS).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => set("view", v)}
            className={`rounded-full px-3 py-1 ${v === view ? "bg-white text-black" : "bg-black/60 text-white"}`}
          >
            {v}
          </button>
        ))}
        {(["manual", "automatic"] as const).map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => set("box", g)}
            className={`rounded-full px-3 py-1 ${g === gearbox ? "bg-sky-300 text-black" : "bg-black/60 text-white"}`}
          >
            {g}
          </button>
        ))}
        {(["high", "low"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => set("tier", t)}
            className={`rounded-full px-3 py-1 ${t === tier ? "bg-amber-300 text-black" : "bg-black/60 text-white"}`}
          >
            {t}
          </button>
        ))}
        <button
          type="button"
          onClick={() => set("dusk", dusk ? "0" : "1")}
          className={`rounded-full px-3 py-1 ${dusk ? "bg-indigo-300 text-black" : "bg-black/60 text-white"}`}
        >
          dusk
        </button>
        <button
          type="button"
          onClick={() => set("panel", params.get("panel") === "0" ? "1" : "0")}
          className="rounded-full bg-black/60 px-3 py-1 text-white"
        >
          panel
        </button>
      </nav>
      {said && (
        <p
          role="status"
          className="absolute top-12 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-sm text-white"
        >
          {said}
        </p>
      )}
      {params.get("panel") !== "0" && (
        <CabinControlsPanel
          controls={controls}
          onMove={work}
          className="absolute right-2 bottom-2 left-2 sm:left-auto sm:max-w-3xl"
        />
      )}
    </main>
  );
}

function Cabin({
  src,
  view,
  custom,
  tint,
  gearbox,
  liveMirrors,
  controls,
  dusk,
  look,
  tier,
  onPart,
}: {
  src: string;
  view: string;
  custom: { from?: Vec; at?: Vec };
  tint?: string;
  gearbox: Gearbox;
  /** The mirrors live (high tier), else they hold the sky. */
  liveMirrors: boolean;
  controls: Controls;
  dusk: boolean;
  /** The school's (or an exclusive promotion's) livery, or none. */
  look: CabinLook | null;
  tier: BoardTier;
  /** A part of the cabin tapped, and whether high on it (a stalk's up). */
  onPart: (part: string, up: boolean) => void;
}) {
  const gltf = useAnyModel(src);
  const camera = useThree((s) => s.camera);
  const eye = (gltf.scene.children[0]?.userData.eye ?? [0.4, 1.1, 0]) as Vec;
  const from = custom.from ?? VIEWS[view]!.from;
  const at = custom.at ?? VIEWS[view]!.at;
  const scene = React.useMemo(() => {
    const scene = gltf.scene.clone(true);
    // The sun's shade falls in the cabin (`Sunlight` in outside.tsx).
    scene.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    // The mirrors set as a driver sets them.
    aimMirrors(
      scene,
      (scene.children[0]?.userData.eye ?? [0.36, 1.13, 0.03]) as Vec,
    );
    const selector = scene.getObjectByName("selector");
    if (selector) selector.visible = gearbox === "automatic";
    if (tint) {
      scene.getObjectByName(tint)?.traverse((o) => {
        if ("material" in o && o.material) {
          o.material = new MeshBasicMaterial({ color: "#ff2a2a" });
        }
      });
    }
    return scene;
  }, [gltf.scene, tint, gearbox]);
  const position: Vec = [eye[0] + from[0], eye[1] + from[1], eye[2] + from[2]];
  const target: Vec = [eye[0] + at[0], eye[1] + at[1], eye[2] + at[2]];
  React.useLayoutEffect(() => {
    camera.position.set(...position);
    camera.lookAt(...target);
    flag().cabinReady = true;
    return () => {
      flag().cabinReady = false;
    };
    // The view's numbers are fixed for each key of the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);
  return (
    <>
      <primitive
        object={scene}
        dispose={null}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          // The part is the named pivot above what was hit.
          let o: THREE.Object3D | null = e.object;
          while (o && !TAPPABLE.has(o.name)) o = o.parent;
          if (!o) return;
          e.stopPropagation();
          const pivot = o.getWorldPosition(new THREE.Vector3());
          onPart(o.name, e.point.y > pivot.y);
        }}
      />
      <CabinLivery scene={scene} look={look} tier={tier} />
      <CabinControlsView
        scene={scene}
        controls={controls}
        dusk={dusk}
        onFlash={(on) => playCabin(on ? "tick" : "tock")}
      />
      {view === "footwell" && (
        // The footwell is dark under the dash: a soft lamp at the knees,
        // as the lessons' footwell shot will have.
        <pointLight
          position={[eye[0], eye[1] - 0.45, eye[2] - 0.55]}
          intensity={0.6}
          distance={1.2}
          decay={1.2}
        />
      )}
      {gearbox === "manual" && (
        <ManualParts
          scene={scene}
          materials={gltf.materials}
          gear={controls.gear}
          clutch={controls.pedals.clutch}
        />
      )}
      {liveMirrors && <LiveMirrors scene={scene} />}
      {view === "outside" || view === "behind" ? (
        // Walking round the car: above the ground, a few metres off.
        <OrbitControls
          target={target}
          rotateSpeed={0.6}
          minDistance={2.6}
          maxDistance={9}
          maxPolarAngle={Math.PI * 0.49}
        />
      ) : (
        // A head turning in the seat.
        <OrbitControls target={target} enableZoom={false} rotateSpeed={-0.35} />
      )}
    </>
  );
}

/** The parts that do something when tapped. */
const TAPPABLE = new Set([
  "stalk_indicator",
  "stalk_wiper",
  "handbrake",
  "pedal_brake",
  "pedal_accel",
  "selector",
  "wheel",
]);

/** What tapping a part does: a stalk flicked up or down, a lever pulled. */
function partMoves(part: string, up: boolean, c: Controls): [Move] {
  switch (part) {
    case "stalk_indicator": {
      const side = up ? "right" : "left";
      return [{ type: "indicate", side: c.indicator === side ? null : side }];
    }
    case "stalk_wiper": {
      const order = ["off", "intermittent", "slow", "fast"] as const;
      return [
        {
          type: "wipers",
          to: order[(order.indexOf(c.wipers) + 1) % order.length]!,
        },
      ];
    }
    case "handbrake":
      return [{ type: "handbrake", on: !c.handbrake }];
    case "pedal_brake":
      return [{ type: "pedal", pedal: "brake", down: !c.pedals.brake }];
    case "pedal_accel":
      return [
        { type: "pedal", pedal: "accelerator", down: !c.pedals.accelerator },
      ];
    case "selector": {
      const i = AUTO_GEARS.indexOf(c.gear as (typeof AUTO_GEARS)[number]);
      return [{ type: "gear", to: AUTO_GEARS[(i + 1) % AUTO_GEARS.length]! }];
    }
    default:
      return [{ type: "horn", on: !c.horn }];
  }
}

/** The sound of a move: a click, the ratchet, a gear going in or not. */
function soundFor(m: Move, outcome: Outcome, gearbox: Controls["gearbox"]) {
  if (outcome.kind === "refused") {
    if (outcome.why === "clutch-first") playCabin("grind");
    return;
  }
  if (outcome.kind === "nothing") return;
  switch (m.type) {
    case "handbrake":
      playCabin(m.on ? "ratchet" : "release");
      return;
    case "gear":
      playCabin(gearbox === "automatic" ? "select" : "clunk");
      return;
    case "horn":
      if (m.on) playCabin("horn");
      return;
    case "pedal":
      if (m.pedal === "clutch" && m.down) playCabin("clutch", 0.6);
      return;
    default:
      playCabin("click");
  }
}
