/**
 * The haze's reach for a scene shot from further back than a street (the
 * triangle lab's bend, a night road): the canvas sets its fog for a
 * street's distances, so a wide shot would be lost in it. This moves the
 * haze out while the scene is shown, and puts it back after.
 */
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

export function FogReach({ near, far }: { near: number; far: number }) {
  const { scene, invalidate } = useThree();
  React.useEffect(() => {
    const fog = scene.fog;
    if (!(fog instanceof THREE.Fog)) return;
    const was = { near: fog.near, far: fog.far };
    fog.near = near;
    fog.far = far;
    invalidate();
    return () => {
      fog.near = was.near;
      fog.far = was.far;
    };
  }, [scene, near, far, invalidate]);
  return null;
}
