/**
 * One way to load a picture as a texture: R3F's `useLoader` with our
 * retrying, cross-origin loader (`SturdyTextureLoader`). It suspends until
 * the picture is in and caches it by address.
 *
 * R3F v9 no longer marks colour pictures as sRGB, so this does: pass
 * `{ data: true }` for normal maps and other non-colour data.
 *
 * The cached texture is shared. To change its wrapping or repeat for one
 * use, `clone()` it in a `useMemo` (a clone shares the picture on the GPU).
 */
import { useLoader } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { SturdyTextureLoader } from "~/lib/sturdy-loaders";

type Options = {
  /** Not a colour picture (a normal or roughness map): keep it linear. */
  data?: boolean;
  /** Sharper at a glancing angle (roads); capped by the GPU. */
  anisotropy?: number;
};

function prepared(texture: THREE.Texture, options: Options) {
  const space = options.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (texture.colorSpace !== space) {
    texture.colorSpace = space;
    texture.needsUpdate = true;
  }
  if (options.anisotropy && texture.anisotropy < options.anisotropy) {
    texture.anisotropy = options.anisotropy;
    texture.needsUpdate = true;
  }
  return texture;
}

export function useSturdyTexture(url: string, options?: Options): THREE.Texture;
export function useSturdyTexture(
  urls: readonly string[],
  options?: Options,
): THREE.Texture[];
export function useSturdyTexture(
  url: string | readonly string[],
  options: Options = {},
): THREE.Texture | THREE.Texture[] {
  const loaded = useLoader(SturdyTextureLoader, url as string | string[]) as
    THREE.Texture | THREE.Texture[];
  const { data, anisotropy } = options;
  return React.useMemo(
    () =>
      Array.isArray(loaded)
        ? loaded.map((t) => prepared(t, { data, anisotropy }))
        : prepared(loaded as THREE.Texture, { data, anisotropy }),
    [loaded, data, anisotropy],
  );
}

useSturdyTexture.preload = (url: string): void => {
  useLoader.preload(SturdyTextureLoader, url);
};

useSturdyTexture.clear = (url: string): void => {
  useLoader.clear(SturdyTextureLoader, url);
};
