/**
 * The small things that make a roadside Kenyan (owner, 2026-12-05: "better
 * environment realism to mimic kenyan roads"), each a standing thing a
 * scene places by name (`StandingView` in `cast.tsx`):
 *
 *  - livestock on the verge: a goat grazing, a hen by a duka's step, a
 *    donkey tethered by a plot (Microsoft Rocketbox's animals, MIT, already
 *    built light: `ANIMAL_FILES`), standing still in their own pose;
 *  - a black plastic water tank on a steel stand behind a duka, as every
 *    trading centre has (built here: a ribbed drum, its lid, four legs);
 *  - a run of mabati fence round a plot: corrugated sheets on wooden posts,
 *    bright or rusted (the duka roofs' own textures).
 *
 * Each is marked for the scenes' overlap check (`stillData`), so a car is
 * never drawn through one.
 */
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import type { BoardTier } from "~/lib/board/quality";
import { useAnyModel } from "~/lib/three/use-model";

import { fitOf } from "./fit";
import { stillData } from "./overlap-watch";
import { seeded } from "./road-wear";
import { ANIMAL_FILES, TEXTURES } from "./world-assets.gen";

export type AnimalName = "goat" | "chicken" | "donkey";

/** A coat for an animal whose file has no colour picture of its own. */
const COATS: Partial<Record<AnimalName, string>> = { donkey: "#857c72" };

/** An animal standing at a spot (m), its head toward `heading` (radians). */
export function Livestock({
  name,
  x,
  z,
  y = 0,
  heading = 0,
  tier,
}: {
  name: AnimalName;
  x: number;
  z: number;
  y?: number;
  heading?: number;
  tier: BoardTier;
}) {
  const spec = ANIMAL_FILES[name];
  const gltf = useAnyModel(spec.src);
  // A skinned model's copy needs its own skeleton. A coat its file lacks
  // (the donkey's colour picture was lost in its build: plain yellow, half
  // see-through) is painted in its own colour.
  const model = React.useMemo(() => {
    const copy = cloneSkinned(gltf.scene);
    const coat = COATS[name];
    if (coat) {
      copy.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        const old = mesh.material as THREE.MeshStandardMaterial;
        if (old.map) return;
        const own = old.clone();
        own.color.set(coat);
        own.transparent = false;
        own.opacity = 1;
        mesh.material = own;
      });
    }
    return copy;
  }, [gltf, name]);
  const fit = React.useMemo(
    () => fitOf(model, { length: spec.length }),
    [model, spec.length],
  );
  React.useEffect(() => {
    model.traverse((m) => {
      m.castShadow = tier === "high";
    });
  }, [model, tier]);
  // Its length along whichever axis the model has it.
  const base = fit.along === "x" ? 0 : Math.PI / 2;
  return (
    <group
      position={[x, y, z]}
      rotation-y={heading + base}
      userData={stillData(name, {
        hl: Math.max(fit.across, fit.deep) / 2,
        hw: Math.min(fit.across, fit.deep) / 2,
      })}
    >
      <group scale={fit.scale}>
        <primitive object={model} position={fit.offset} dispose={null} />
      </group>
    </group>
  );
}

// ---- a water tank ----------------------------------------------------------------

let tankParts: {
  drum: THREE.BufferGeometry;
  lid: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
  deck: THREE.BufferGeometry;
  plastic: THREE.Material;
  steel: THREE.Material;
} | null = null;

/** A 2,000-litre tank's drum: ribbed, a little narrower at the top. */
function tankShared() {
  if (tankParts) return tankParts;
  const r = 0.68;
  const h = 1.45;
  const profile: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 12; i += 1) {
    const y = (h * i) / 12;
    // Ribs every few rings, as the moulded tanks have.
    const rib = i % 3 === 1 ? 0.025 : 0;
    profile.push(new THREE.Vector2(r - (0.05 * y) / h + rib, y));
  }
  profile.push(new THREE.Vector2(r - 0.18, h + 0.08));
  profile.push(new THREE.Vector2(0, h + 0.1));
  tankParts = {
    drum: new THREE.LatheGeometry(profile, 18),
    lid: new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12),
    leg: new THREE.BoxGeometry(0.07, 1, 0.07),
    deck: new THREE.BoxGeometry(1.5, 0.06, 1.5),
    plastic: new THREE.MeshStandardMaterial({
      color: "#141516",
      roughness: 0.55,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: "#5a5650",
      roughness: 0.7,
      metalness: 0.4,
    }),
  };
  return tankParts;
}

/** A black water tank on a steel stand, `stand` metres up (m, its middle). */
export function WaterTank({
  x,
  z,
  y = 0,
  stand = 2.2,
  tier,
}: {
  x: number;
  z: number;
  y?: number;
  stand?: number;
  tier: BoardTier;
}) {
  const p = tankShared();
  const shadows = tier === "high";
  return (
    <group
      position={[x, y, z]}
      userData={stillData("water tank", { hl: 0.75, hw: 0.75 })}
    >
      {[
        [0.68, 0.68],
        [-0.68, 0.68],
        [0.68, -0.68],
        [-0.68, -0.68],
      ].map(([lx, lz]) => (
        <mesh
          key={`${lx}${lz}`}
          geometry={p.leg}
          material={p.steel}
          position={[lx!, stand / 2, lz!]}
          scale={[1, stand, 1]}
          castShadow={shadows}
          dispose={null}
        />
      ))}
      <mesh
        geometry={p.deck}
        material={p.steel}
        position={[0, stand, 0]}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        geometry={p.drum}
        material={p.plastic}
        position={[0, stand + 0.03, 0]}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        geometry={p.lid}
        material={p.plastic}
        position={[0, stand + 1.58, 0]}
        dispose={null}
      />
    </group>
  );
}

// ---- a mabati fence ----------------------------------------------------------------

const FENCE_HIGH = 2.1;

/**
 * A run of mabati fence `length` metres long, centred on its spot and
 * along its own x after `turn`: sheets on wooden posts every 2.4 m.
 */
export function MabatiFence({
  x,
  z,
  length,
  turn = 0,
  rust = false,
  tier,
}: {
  x: number;
  z: number;
  length: number;
  turn?: number;
  rust?: boolean;
  tier: BoardTier;
}) {
  const set = rust ? TEXTURES["mabati-rust"] : TEXTURES.mabati;
  const urls = React.useMemo(() => [set.colour, set.normal], [set]);
  const [colour, normal] = useSturdyTexture(urls);
  // The sheet's pictures, tiled to its size. The material is JSX (React
  // Three Fiber frees it): a material freed by hand in an effect is freed
  // by React's second run in development while shaders still compile.
  const maps = React.useMemo(() => {
    const tile = (t: THREE.Texture) => {
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      // The ridges run up the sheet.
      c.rotation = Math.PI / 2;
      c.repeat.set(FENCE_HIGH / set.metres, length / set.metres);
      c.needsUpdate = true;
      return c;
    };
    return { map: tile(colour!), normal: normal ? tile(normal) : null };
  }, [colour, normal, set.metres, length]);
  React.useEffect(
    () => () => {
      maps.map.dispose();
      maps.normal?.dispose();
    },
    [maps],
  );
  const posts = Math.max(2, Math.round(length / 2.4) + 1);
  const shadows = tier === "high";
  return (
    <group
      position={[x, 0, z]}
      rotation-y={turn}
      userData={stillData("mabati fence", { hl: length / 2, hw: 0.1 })}
    >
      <mesh position={[0, FENCE_HIGH / 2 + 0.05, 0]} castShadow={shadows}>
        <planeGeometry args={[length, FENCE_HIGH]} />
        <meshStandardMaterial
          map={maps.map}
          normalMap={maps.normal}
          roughness={rust ? 0.8 : 0.45}
          metalness={rust ? 0.2 : 0.55}
          side={THREE.DoubleSide}
        />
      </mesh>
      {Array.from({ length: posts }, (_, i) => (
        <mesh
          key={i}
          position={[-length / 2 + (length * i) / (posts - 1), 1.1, -0.06]}
          castShadow={shadows}
        >
          <boxGeometry args={[0.09, 2.2, 0.09]} />
          <meshStandardMaterial color="#5b4630" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

// ---- the open ground ---------------------------------------------------------------

/**
 * The open ground beyond the verges as it is in Kenya, not one even green:
 * bare red murram, straw-dry grass, darker scrub, and a footpath or two worn
 * across it (toward the dukas, as people cut across). One small picture,
 * soft, laid just over the far grass and under every road and verge.
 */
export function GroundPatches({
  x0,
  x1,
  z0,
  z1,
  y = -0.015,
  seed,
}: {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y?: number;
  seed: number;
}) {
  const texture = React.useMemo(() => {
    if (typeof document === "undefined") return null;
    // Small: the GPU's smoothing softens it over the field.
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext("2d");
    if (!g) return null;
    const rand = seeded(seed);
    // A patch is a ragged cluster of small, stretched, soft blobs (a
    // gradient each, never the canvas's slow blur), never one round disc:
    // from high up, discs read as polka dots.
    const patch = (colour: string, alpha: number, r: number) => {
      const cx = rand() * size;
      const cz = rand() * size;
      const lean = rand() * Math.PI;
      const parts = 6 + Math.floor(rand() * 6);
      for (let i = 0; i < parts; i += 1) {
        const d = r * Math.sqrt(rand());
        const a = rand() * Math.PI * 2;
        const pr = r * (0.2 + rand() * 0.35);
        g.save();
        g.translate(cx + Math.cos(a) * d * 1.6, cz + Math.sin(a) * d * 0.7);
        g.rotate(lean + (rand() - 0.5));
        g.scale(1.2 + rand(), 1);
        const soft = g.createRadialGradient(0, 0, 0, 0, 0, pr);
        soft.addColorStop(0, `rgba(${colour},${alpha * (0.5 + rand() * 0.5)})`);
        soft.addColorStop(1, `rgba(${colour},0)`);
        g.fillStyle = soft;
        g.fillRect(-pr, -pr, pr * 2, pr * 2);
        g.restore();
      }
    };
    // Straw-dry grass, broad; bare murram; darker scrub, smaller.
    for (let i = 0; i < 30; i += 1)
      patch("206,182,118", 0.22, 15 + rand() * 30);
    for (let i = 0; i < 24; i += 1) patch("150,78,48", 0.26, 5 + rand() * 13);
    for (let i = 0; i < 34; i += 1) patch("66,70,34", 0.2, 4 + rand() * 10);
    // Footpaths worn across the fields: thin, wandering, murram.
    g.strokeStyle = "rgba(132,86,60,0.38)";
    g.lineCap = "round";
    for (let p = 0; p < 2; p += 1) {
      g.lineWidth = 1.5 + rand();
      g.beginPath();
      let px = rand() * size;
      let pz = p === 0 ? 0 : size;
      g.moveTo(px, pz);
      for (let s = 0; s < 14; s += 1) {
        px += (rand() - 0.5) * 35;
        pz += ((p === 0 ? 1 : -1) * size) / 14;
        g.lineTo(px, pz);
      }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [seed]);
  React.useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <mesh
      position={[(x0 + x1) / 2, y, (z0 + z1) / 2]}
      rotation-x={-Math.PI / 2}
      receiveShadow
    >
      <planeGeometry args={[x1 - x0, z1 - z0]} />
      <meshStandardMaterial
        map={texture}
        transparent
        depthWrite={false}
        roughness={1}
      />
    </mesh>
  );
}
