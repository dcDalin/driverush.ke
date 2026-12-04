/**
 * The scene's own light, changed by what is in it: rain dims the sun and
 * the sky and greys the haze while it falls (`Overcast` in `weather.tsx`).
 * The canvas (`world-canvas.tsx`) owns its lights and fog as JSX and reads
 * this; nothing searches the scene for a light to change.
 */
import * as React from "react";
import type * as THREE from "three";

/** Raises (1) or lowers (-1) the count of things clouding the sky. */
export const OvercastContext = React.createContext<(change: 1 | -1) => void>(
  () => {},
);

/** While this component is up, the sky is overcast. */
export function useOvercast() {
  const change = React.useContext(OvercastContext);
  React.useEffect(() => {
    change(1);
    return () => change(-1);
  }, [change]);
}

/**
 * The canvas's sun, for a camera that rides along a road and takes the
 * sun's shadows with it (`FollowCamera`). Null outside a scene's canvas.
 */
export const SunContext =
  React.createContext<React.RefObject<THREE.DirectionalLight | null> | null>(
    null,
  );
