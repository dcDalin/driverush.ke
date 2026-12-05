/**
 * The cabin's three mirrors, live (owner, 2026-12-05: "realistic rear view
 * and side mirror reflection"): each mirror's glass becomes a planar
 * reflector (three's `Reflector`) that draws the scene from the mirror
 * image of the eye, every frame the scene draws. So the rear-view mirror
 * holds the cabin, the back window and the yard behind; each door mirror
 * the car's flank and the yard; and both shift as the learner looks about,
 * as real mirrors do. High tier only: each mirror is one more drawing of
 * the scene. The low tier keeps the glass's own reflection of the sky.
 *
 * The cabin file gives each mirror's glass as `mirror_<name>`, a bare
 * pivot whose z axis is the way the glass faces, with its shape in
 * `mirror_<name>_shape` (`scripts/build-cockpit.mjs`). The reflector takes
 * the shape's place, with its geometry and transform.
 */
import { createPortal, extend, type ThreeElement } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

extend({ Reflector });
declare module "@react-three/fiber" {
  // Adding to R3F's own list of elements needs an interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface ThreeElements {
    reflector: ThreeElement<typeof Reflector>;
  }
}

/**
 * Each mirror's glass: a faint tint (a door mirror's glass is a little
 * blue and darker than the one inside), and the most pixels across its
 * picture.
 */
const MIRRORS = {
  mirror_rear: { tint: "#c4c7ca", pixels: 1024 },
  mirror_left: { tint: "#aab4bf", pixels: 640 },
  mirror_right: { tint: "#aab4bf", pixels: 640 },
} as const;

type Glass = {
  name: keyof typeof MIRRORS;
  shape: THREE.Mesh;
  size: [number, number];
};

/** The mirrors of a cabin scene (`useAnyModel`), live. */
export function LiveMirrors({ scene }: { scene: THREE.Object3D }) {
  const glasses = React.useMemo(() => {
    const out: Glass[] = [];
    for (const name of Object.keys(MIRRORS) as (keyof typeof MIRRORS)[]) {
      let shape: THREE.Mesh | null = null;
      scene.getObjectByName(name)?.traverse((o) => {
        if (!shape && o instanceof THREE.Mesh) shape = o;
      });
      if (!shape) continue;
      const mesh: THREE.Mesh = shape;
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      const w = (box.max.x - box.min.x) * mesh.scale.x;
      const h = (box.max.y - box.min.y) * mesh.scale.y;
      out.push({ name, shape: mesh, size: [w, h] });
    }
    return out;
  }, [scene]);
  // The live glass stands where the still glass was.
  React.useLayoutEffect(() => {
    for (const g of glasses) g.shape.visible = false;
    return () => {
      for (const g of glasses) g.shape.visible = true;
    };
  }, [glasses]);
  return (
    <>
      {glasses.map((g) =>
        g.shape.parent ? (
          <React.Fragment key={g.name}>
            {createPortal(<LiveGlass glass={g} />, g.shape.parent)}
          </React.Fragment>
        ) : null,
      )}
    </>
  );
}

function LiveGlass({ glass }: { glass: Glass }) {
  const { tint, pixels } = MIRRORS[glass.name];
  const [w, h] = glass.size;
  const across = w >= h ? pixels : Math.round((pixels * w) / h);
  const up = w >= h ? Math.round((pixels * h) / w) : pixels;
  const args = React.useMemo(
    () =>
      [
        glass.shape.geometry,
        {
          textureWidth: across,
          textureHeight: Math.max(up, 64),
          clipBias: 0.002,
          color: new THREE.Color(tint),
          multisample: 4,
        },
      ] as const,
    [glass.shape.geometry, across, up, tint],
  );
  const ref = React.useRef<Reflector>(null);
  React.useEffect(() => () => ref.current?.dispose(), []);
  return (
    <reflector
      ref={ref}
      args={args}
      position={glass.shape.position}
      quaternion={glass.shape.quaternion}
      scale={glass.shape.scale}
    />
  );
}
