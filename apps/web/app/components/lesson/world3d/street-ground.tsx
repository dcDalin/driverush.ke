/**
 * A street scene's ground in 3D, from its layout (`StreetLayout`): the
 * tarmac with its markings, raised pavements with kerbs, a strip of red
 * murram and grass beyond, a side road, a zebra, a matatu stage. Real
 * surfaces (Poly Haven's CC0 tar, paving, earth and grass, tiled by the
 * metre); the markings are drawn in the page onto one texture laid over
 * the tar, so they are crisp and cost no download.
 *
 * Metres, on the flat: scene x is world x, scene y is world z (the street
 * runs along x; your lane is the far one, Kenya keeps left).
 */
import { useThree } from "@react-three/fiber";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";

import { STREET, type StreetLayout } from "~/lib/lesson/street/street";

import { Tree } from "./models";
import { along, hashOf, wearPaint, weatherTar } from "./road-wear";
import { Acacias, PowerLine } from "./roadside";
import { toMetres } from "./sample";
import { GroundPatches } from "./verge-life";
import { type TextureName, TEXTURES } from "./world-assets.gen";

/** How far the street runs past the scene's ends (m), so no edge shows. */
const RUN_ON = 45;
const KERB = 0.15;
const PAVEMENT = toMetres(14);

const ROAD = {
  top: toMetres(STREET.road.top),
  bottom: toMetres(STREET.road.bottom),
  middle: toMetres(STREET.road.middle),
};
const WIDTH = toMetres(STREET.width);
const X0 = -RUN_ON;
const X1 = WIDTH + RUN_ON;

const WHITE = "#ecebe4";
const YELLOW = "#e2ad1f";

/** A tiled surface: its colour and normal maps, repeated by the metre. */
function useSurface(name: TextureName, w: number, h: number) {
  const t = TEXTURES[name];
  // The sturdy loader's cache, which the warm-up fills (`warm.ts`): the
  // colour as a colour, the normal kept linear.
  const colourMap = useSturdyTexture(t.colour);
  const normalMaps = useSturdyTexture(t.normal ? [t.normal] : [], {
    data: true,
  });
  const gl = useThree((s) => s.gl);
  return React.useMemo(() => {
    const maps = [colourMap, ...normalMaps];
    const [colour, normal] = maps.map((m) => {
      const c = m.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(w / t.metres, h / t.metres);
      c.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      c.needsUpdate = true;
      return c;
    });
    colour!.colorSpace = THREE.SRGBColorSpace;
    return { map: colour!, normalMap: normal ?? null };
  }, [colourMap, normalMaps, w, h, t.metres, gl]);
}

/** The markings on the tar, drawn once onto a canvas texture. */
function useMarkings(layout: StreetLayout) {
  const gl = useThree((s) => s.gl);
  return React.useMemo(() => {
    const perMetre = 40;
    const w = Math.round((X1 - X0) * perMetre);
    const h = Math.round((ROAD.bottom - ROAD.top) * perMetre);
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(w, 8192);
    canvas.height = h;
    const k = canvas.width / (X1 - X0);
    const ctx = canvas.getContext("2d")!;
    const px = (x: number) => (x - X0) * k;
    const pz = (z: number) => (z - ROAD.top) * k;
    // Worn paint: not quite opaque, a little uneven.
    ctx.globalAlpha = 0.9;
    // Edge lines, a hand's width in from each kerb.
    ctx.fillStyle = WHITE;
    for (const z of [ROAD.top + 0.25, ROAD.bottom - 0.25]) {
      ctx.fillRect(0, pz(z) - 0.06 * k, canvas.width, 0.12 * k);
    }
    // The centre line: broken (3 m of paint, 4.5 m gap) or solid.
    const centre = layout.centre ?? "broken";
    ctx.fillStyle = YELLOW;
    if (centre === "solid") {
      ctx.fillRect(0, pz(ROAD.middle) - 0.07 * k, canvas.width, 0.14 * k);
    } else if (centre === "broken") {
      for (let x = X0 - 1; x < X1; x += 7.5) {
        ctx.fillRect(px(x), pz(ROAD.middle) - 0.07 * k, 3 * k, 0.14 * k);
      }
    }
    // A zebra: white bars along the road, half a metre each.
    if (layout.zebra) {
      const x0 = toMetres(layout.zebra.x);
      const x1 = toMetres(layout.zebra.x + layout.zebra.width);
      ctx.fillStyle = WHITE;
      for (let z = ROAD.top + 0.35; z < ROAD.bottom - 0.35; z += 1) {
        ctx.fillRect(px(x0), pz(z), (x1 - x0) * k, 0.5 * k);
      }
    }
    // A matatu stage: a yellow box, dashed, against the far kerb.
    if (layout.stage) {
      const x0 = toMetres(layout.stage.from);
      const x1 = toMetres(layout.stage.to);
      ctx.strokeStyle = YELLOW;
      ctx.lineWidth = 0.12 * k;
      ctx.setLineDash([0.6 * k, 0.5 * k]);
      ctx.strokeRect(px(x0), pz(ROAD.top + 0.1), (x1 - x0) * k, 2 * k);
      ctx.setLineDash([]);
    }
    // The side road's mouth: a give-way line across it, white and dashed.
    const side = layout.sideRoad;
    if (side) {
      const x0 = toMetres(side.x - side.width / 2);
      const x1 = toMetres(side.x + side.width / 2);
      const z = side.side === "far" ? ROAD.top + 0.05 : ROAD.bottom - 0.25;
      ctx.fillStyle = WHITE;
      for (let x = x0; x < x1; x += 1) {
        ctx.fillRect(px(x), pz(z), 0.6 * k, 0.2 * k);
      }
      // No edge line across the mouth.
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      const edge = side.side === "far" ? ROAD.top + 0.25 : ROAD.bottom - 0.25;
      ctx.fillRect(px(x0), pz(edge) - 0.1 * k, (x1 - x0) * k, 0.2 * k);
      ctx.globalCompositeOperation = "source-over";
    }
    // No tar here is fresh: the paint worn, patches, oil down each lane,
    // dust from the verges along the kerbs (`road-wear.ts`).
    const seed = hashOf(JSON.stringify(layout));
    wearPaint(ctx, seed);
    const step = 2 * k;
    const lane = (units: number) =>
      along(
        { x: 0, y: pz(toMetres(units)) },
        { x: canvas.width, y: pz(toMetres(units)) },
        step,
      );
    weatherTar(ctx, {
      perMetre: k,
      lanes: [lane(STREET.lane.yours), lane(STREET.lane.oncoming)],
      edges: [
        {
          points: along({ x: 0, y: 0 }, { x: canvas.width, y: 0 }, step),
          out: { x: 0, y: -1 },
        },
        {
          points: along(
            { x: 0, y: canvas.height },
            { x: canvas.width, y: canvas.height },
            step,
          ),
          out: { x: 0, y: 1 },
        },
      ],
      seed,
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return texture;
  }, [layout, gl]);
}

/** A flat rectangle on the ground (x0..x1, z0..z1) at height y. */
function Flat({
  x0,
  x1,
  z0,
  z1,
  y = 0,
  children,
  receive = true,
}: {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y?: number;
  children: React.ReactNode;
  receive?: boolean;
}) {
  return (
    <mesh
      position={[(x0 + x1) / 2, y, (z0 + z1) / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow={receive}
    >
      <planeGeometry args={[x1 - x0, z1 - z0]} />
      {children}
    </mesh>
  );
}

/** A slab of pavement with its kerb face toward the road. */
function Pavement({
  x0,
  x1,
  z0,
  z1,
}: {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}) {
  const top = useSurface("paving", x1 - x0, z1 - z0);
  const kerb = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#8f8c84", roughness: 0.92 }),
    [],
  );
  const paving = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: top.map,
        roughness: 0.95,
        color: "#d8d4ca",
      }),
    [top.map],
  );
  // Box faces: +x, -x, +y (top), -y, +z, -z.
  const materials = React.useMemo(
    () => [kerb, kerb, paving, kerb, kerb, kerb],
    [kerb, paving],
  );
  return (
    <mesh
      position={[(x0 + x1) / 2, KERB / 2, (z0 + z1) / 2]}
      material={materials}
      receiveShadow
      castShadow
    >
      <boxGeometry args={[x1 - x0, KERB, z1 - z0]} />
    </mesh>
  );
}

export function StreetGround({ layout }: { layout: StreetLayout }) {
  const span = X1 - X0;
  const tar = useSurface("tar", span, ROAD.bottom - ROAD.top);
  const grass = useSurface("grass", 300, 260);
  const earth = useSurface("earth", span, 2.5);
  const markings = useMarkings(layout);
  const side = layout.sideRoad;
  const sideTar = useSurface("tar", side ? toMetres(side.width) : 1, 40);

  const farEdge = ROAD.top - PAVEMENT;
  const nearEdge = ROAD.bottom + PAVEMENT;
  const pavementPieces = (z0: number, z1: number, here: boolean) => {
    if (!side || !here) return [{ x0: X0, x1: X1, z0, z1 }];
    const a = toMetres(side.x - side.width / 2);
    const b = toMetres(side.x + side.width / 2);
    return [
      { x0: X0, x1: a, z0, z1 },
      { x0: b, x1: X1, z0, z1 },
    ];
  };

  return (
    <group>
      {/* Power poles along the far verge, acacias back in the grass. */}
      <PowerLine x0={X0 + 6} x1={X1 - 6} z={farEdge + 0.35} />
      <Acacias x0={X0} x1={X1} z0={farEdge - 40} z1={farEdge - 14} count={14} />
      <Acacias
        x0={X0}
        x1={X1}
        z0={nearEdge + 30}
        z1={nearEdge + 60}
        count={8}
        seed={2}
      />
      {/* Scrub on the verges, a cypress hedge behind the far side. */}
      {[-8, 14, 33, 52].map((x, i) => (
        <Tree
          key={`scrub-${x}`}
          name={i % 2 ? "scrub" : "bush"}
          x={x}
          z={nearEdge + 3.2 + (i % 3) * 0.6}
          turn={i * 1.7}
          tier="low"
        />
      ))}
      {[-20, -12, 60, 68].map((x) => (
        <Tree
          key={`hedge-${x}`}
          name="hedge-cypress"
          x={x}
          z={farEdge - 3.6}
          tier="low"
        />
      ))}
      {/* Grass to the horizon. */}
      <Flat x0={X0 - 80} x1={X1 + 80} z0={-130} z1={130} y={-0.02}>
        <meshStandardMaterial
          map={grass.map}
          normalMap={grass.normalMap}
          roughness={1}
          color="#d6cf9a"
        />
      </Flat>
      {/* Patches of bare murram, dry grass and scrub; footpaths. */}
      <GroundPatches
        x0={X0 - 80}
        x1={X1 + 80}
        z0={-130}
        z1={130}
        seed={hashOf(JSON.stringify(layout))}
      />
      {/* Murram verges beside each pavement. */}
      {[
        [farEdge - 2.5, farEdge],
        [nearEdge, nearEdge + 2.5],
      ].map(([z0, z1]) => (
        <Flat key={z0} x0={X0} x1={X1} z0={z0!} z1={z1!} y={-0.01}>
          <meshStandardMaterial
            map={earth.map}
            normalMap={earth.normalMap}
            roughness={1}
            color="#e2c7b0"
          />
        </Flat>
      ))}
      {/* The tar, and its markings over it. */}
      <Flat x0={X0} x1={X1} z0={ROAD.top} z1={ROAD.bottom}>
        <meshStandardMaterial
          map={tar.map}
          normalMap={tar.normalMap}
          normalScale={new THREE.Vector2(0.6, 0.6)}
          roughness={0.88}
          color="#8a8a8a"
        />
      </Flat>
      <Flat x0={X0} x1={X1} z0={ROAD.top} z1={ROAD.bottom} y={0.004}>
        <meshStandardMaterial
          map={markings}
          transparent
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </Flat>
      {side ? (
        <Flat
          x0={toMetres(side.x - side.width / 2)}
          x1={toMetres(side.x + side.width / 2)}
          z0={side.side === "far" ? ROAD.top - 40 : ROAD.bottom}
          z1={side.side === "far" ? ROAD.top : ROAD.bottom + 40}
          y={0.001}
        >
          <meshStandardMaterial
            map={sideTar.map}
            normalMap={sideTar.normalMap}
            roughness={0.88}
            color="#8a8a8a"
          />
        </Flat>
      ) : null}
      {pavementPieces(farEdge, ROAD.top, side?.side === "far").map((p) => (
        <Pavement key={`far-${p.x0}`} {...p} />
      ))}
      {pavementPieces(ROAD.bottom, nearEdge, side?.side === "near").map((p) => (
        <Pavement key={`near-${p.x0}`} {...p} />
      ))}
    </group>
  );
}

/** How high the ground is at a spot (m): a pavement's top, else the road. */
export function groundAt(x: number, z: number, layout: StreetLayout): number {
  const onFar = z >= ROAD.top - PAVEMENT && z < ROAD.top;
  const onNear = z > ROAD.bottom && z <= ROAD.bottom + PAVEMENT;
  if (!onFar && !onNear) return 0;
  const side = layout.sideRoad;
  if (side && side.side === (onFar ? "far" : "near")) {
    const a = toMetres(side.x - side.width / 2);
    const b = toMetres(side.x + side.width / 2);
    if (x > a && x < b) return 0;
  }
  return KERB;
}

/** The middle of the scene (m), for the camera and the sun. */
export const STREET_CENTRE = { x: WIDTH / 2, z: toMetres(STREET.height / 2) };
export const STREET_BOX = {
  x0: 0,
  x1: WIDTH,
  z0: 0,
  z1: toMetres(STREET.height),
};
