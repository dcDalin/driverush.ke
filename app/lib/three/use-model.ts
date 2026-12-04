/**
 * One way to load a 3D model: R3F's `useLoader` with our retrying loader
 * (`SturdyGLTFLoader`) and the meshopt decoder every built model needs. It
 * suspends until the model is in, caches it by address (so the board, the
 * lessons and the tools share one copy) and gives back `nodes` and
 * `materials` typed from the model itself (`models.gen.ts`): a node the model
 * does not have is a compile error.
 *
 * The cached model is shared: never change it. Show a copy (`<Clone>` from
 * drei, or `SkeletonUtils.clone` for people and animals) and dress the copy.
 *
 * `useModel.preload(url)` fetches one ahead, in the background, into the same
 * cache (see `warm.ts`).
 */
import { type ObjectMap, useLoader } from "@react-three/fiber";
import type * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type {
  GLTF,
  GLTFLoader,
} from "three/examples/jsm/loaders/GLTFLoader.js";

import { SturdyGLTFLoader } from "~/lib/sturdy-loaders";

import type { ModelNames } from "./models.gen";

/** A model's address as the code asks for it: its path, maybe with `?v=`. */
export type ModelPath = keyof ModelNames;
export type ModelUrl<P extends ModelPath = ModelPath> = P | `${P}?${string}`;

/** The path part of an address (what `models.gen.ts` is keyed by). */
type PathOf<U extends string> = U extends `${infer P}?${string}` ? P : U;

/** A loaded model, typed by the names in it. */
export type Model<P extends ModelPath = ModelPath> = GLTF &
  ObjectMap & {
    nodes: ModelNames[P]["nodes"];
    materials: Record<ModelNames[P]["materials"], THREE.Material>;
  };

function withMeshopt(loader: THREE.Loader) {
  (loader as GLTFLoader).setMeshoptDecoder(MeshoptDecoder);
}

/** Loads (suspending) and returns a model, typed by its address. */
export function useModel<U extends ModelUrl>(
  url: U,
): Model<PathOf<U> & ModelPath> {
  return useLoader(SturdyGLTFLoader, url, withMeshopt) as unknown as Model<
    PathOf<U> & ModelPath
  >;
}

/**
 * For an address only known at run time (a school's car from the catalog):
 * the same cache, typed loosely. Prefer `useModel` with a literal address.
 */
export function useAnyModel(url: string): GLTF & ObjectMap {
  return useLoader(SturdyGLTFLoader, url, withMeshopt);
}

/** Starts loading a model into the cache, without waiting for it. */
useModel.preload = (url: string): void => {
  useLoader.preload(SturdyGLTFLoader, url, withMeshopt);
};

/** Forgets a model that failed, so Try again asks for it afresh. */
useModel.clear = (url: string): void => {
  useLoader.clear(SturdyGLTFLoader, url);
};
