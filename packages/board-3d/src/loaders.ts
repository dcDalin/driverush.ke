/**
 * three.js loaders that ask once more, after a short wait, when a download
 * fails. A phone on a weak line drops the odd file ("Load failed" on iPhones,
 * "Failed to fetch" in Chrome), and one dropped file shouldn't cost the
 * learner the board or the sign in front of them.
 *
 * They are classes so R3F's `useLoader` can take them (v9 takes a loader
 * class or instance) and cache what they load by address: see
 * `app/lib/three/use-model.ts` and `use-sturdy-texture.ts`.
 *
 * This imports `three`, so only the lazily loaded 3D modules may import it,
 * never anything in the main bundle.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** How long to wait before the second ask. */
const RETRY_AFTER_MS = 1500;

/**
 * Files that failed even after the second ask, by kind. R3F's cache keeps a
 * failure for good, so a scene that tries again first forgets these
 * (`forgetFailedFiles` in `scene-host.tsx`).
 */
const failed = new Map<string, "model" | "texture">();

/** The files that failed since the last call, forgotten here as they go. */
export function takeFailedFiles(): Array<[string, "model" | "texture"]> {
  const out = [...failed];
  failed.clear();
  return out;
}

export class SturdyGLTFLoader extends GLTFLoader {
  override load(
    url: string,
    onLoad: Parameters<GLTFLoader["load"]>[1],
    onProgress?: Parameters<GLTFLoader["load"]>[2],
    onError?: Parameters<GLTFLoader["load"]>[3],
  ): void {
    super.load(url, onLoad, onProgress, () => {
      window.setTimeout(
        () =>
          super.load(url, onLoad, onProgress, (error) => {
            failed.set(url, "model");
            onError?.(error);
          }),
        RETRY_AFTER_MS,
      );
    });
  }
}

/**
 * A picture as a texture, asked for twice before giving up. Pictures from
 * the media bucket are cross-origin: WebGL, the plate canvas and the service
 * worker's cache all need them asked for as `anonymous`.
 */
export class SturdyTextureLoader extends THREE.TextureLoader {
  constructor(manager?: THREE.LoadingManager) {
    super(manager);
    this.setCrossOrigin("anonymous");
  }

  override load(
    url: string,
    onLoad?: (texture: THREE.Texture<HTMLImageElement>) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (err: unknown) => void,
  ): THREE.Texture<HTMLImageElement> {
    let texture: THREE.Texture<HTMLImageElement> | null = null;
    texture = super.load(url, onLoad, onProgress, () => {
      window.setTimeout(() => {
        // The second ask fills the same texture, so whoever holds it sees
        // the picture arrive.
        super.load(
          url,
          (again) => {
            if (texture) {
              texture.image = again.image;
              texture.needsUpdate = true;
              onLoad?.(texture);
            }
          },
          onProgress,
          // The image loader fails with a DOM event, which has no message.
          () => {
            failed.set(url, "texture");
            onError?.(new Error(`Could not load ${url}`));
          },
        );
      }, RETRY_AFTER_MS);
    });
    return texture;
  }
}

/** A picture as a texture outside React (canvas plates, warm-ups). */
export function loadSturdyTexture(url: string): Promise<THREE.Texture> {
  return new SturdyTextureLoader().loadAsync(url);
}
