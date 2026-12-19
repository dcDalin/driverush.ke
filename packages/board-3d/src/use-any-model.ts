/**
 * Loads a 3D model by an address known only at run time (a school's car):
 * R3F's `useLoader` with our retrying loader (`SturdyGLTFLoader`) and the
 * meshopt decoder every built model needs. It suspends until the model is
 * in and caches it by address, so every table on the page shares one copy.
 * The main site's typed `useModel` (`apps/web/app/lib/three/use-model.ts`)
 * is the same cache.
 *
 * The cached model is shared: never change it. Show a copy and dress that.
 */
import { type ObjectMap, useLoader } from "@react-three/fiber";
import type * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type {
  GLTF,
  GLTFLoader,
} from "three/examples/jsm/loaders/GLTFLoader.js";

import { SturdyGLTFLoader } from "./loaders";

/** Gives a loader the meshopt decoder. */
export function withMeshopt(loader: THREE.Loader) {
  (loader as GLTFLoader).setMeshoptDecoder(MeshoptDecoder);
}

/** Loads (suspending) and returns a model, typed loosely. */
export function useAnyModel(url: string): GLTF & ObjectMap {
  return useLoader(SturdyGLTFLoader, url, withMeshopt);
}
