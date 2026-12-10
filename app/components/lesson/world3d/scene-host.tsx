/**
 * A lesson's ONE 3D canvas. Every scene block used to make its own drawing
 * surface, so each block built a new WebGL context: the sky's light worked
 * out again, every shader compiled again, every texture sent to the GPU
 * again, and a phone that allows only a few surfaces lost the oldest. Now
 * the lesson keeps one canvas, as the board course keeps one table
 * (`board/board-stage-host.tsx`): the block on screen claims it, its canvas
 * is moved into the block's slot (a plain DOM move, React keeps it
 * mounted), and the block's scene is drawn in it. What a block brought
 * (shaders, textures, the sky) stays for the next.
 *
 * The slot is `WorldCanvas` (`world-canvas.tsx`): it keeps the loader, the
 * still picture and the block's say over when its scene is ready. This
 * file owns what is the same for every block: the device's tier and rung,
 * the light, the sky, the shader warm-up (`Ready`), a lost surface, and a
 * boundary so a file that fails takes down one scene, never the lesson.
 */
import { FiberProvider } from "its-fine";
import * as React from "react";
import { createPortal } from "react-dom";

import type { BoardTier } from "~/lib/board/quality";
import { importWithRetry } from "~/lib/import-with-retry";

import { canDraw3d, type Light, sceneTier } from "./scene-device";

/** The canvas and all of three.js: fetched once a scene asks for it. */
const SharedCanvas = React.lazy(() =>
  importWithRetry(() => import("./scene-canvas")),
);

/** What the block holding the canvas asks of it. */
export type SceneClaim = {
  /** The block and its try: a new key sets the scene up afresh. */
  key: string;
  label: string;
  light: Light;
  /**
   * The scene brings its own light and sky (the cabin's yard photo): the
   * canvas adds none of its own.
   */
  ownLight?: boolean;
  /** The scene is ready and moving: draw every frame (else on change). */
  playing: boolean;
  /** The scene is ready: the canvas fades in. */
  shown: boolean;
  /** The block's scene, carrying the block's contexts (`useContextBridge`). */
  scene: React.ReactNode;
  /** Everything loaded, compiled and drawn. `first`: the canvas was new. */
  onReady: (first: boolean) => void;
  /** A file or its code failed, or the surface was lost (`lost`). */
  onError: (error: unknown, lost: boolean) => void;
};

/**
 * Who holds the canvas and what they asked, outside React so a block can
 * hand its scene over in its own commit (the canvas renders it at once).
 */
export class HostStore {
  owner: number | null = null;
  claim: SceneClaim | null = null;
  /** Some block has asked for the canvas: from then on it exists. */
  wanted = false;
  private version = 0;
  private listeners = new Set<() => void>();

  constructor(readonly holder: HTMLDivElement | null) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  snapshot = () => this.version;

  private changed() {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** Puts the canvas in this slot; whoever had it shows their still. */
  take(id: number, slot: HTMLElement) {
    if (this.holder && this.holder.parentElement !== slot) {
      slot.appendChild(this.holder);
    }
    if (this.owner === id) return;
    this.owner = id;
    this.claim = null;
    this.wanted = true;
    this.changed();
  }

  /** The holder's scene, as it is now. Ignored from anyone else. */
  set(id: number, claim: SceneClaim) {
    if (this.owner !== id) return;
    this.claim = claim;
    this.changed();
  }

  /** Lets the canvas go (the block left, or its scene failed). */
  release(id: number) {
    if (this.owner !== id) return;
    this.owner = null;
    this.claim = null;
    this.holder?.remove();
    this.changed();
  }
}

type HostValue = {
  store: HostStore;
  /** Null until the browser has said (the server draws loaders only). */
  tier: BoardTier | null;
  drawable: boolean;
};

const HostContext = React.createContext<HostValue | null>(null);

/** The lesson's canvas, or null outside a `SceneHost`. */
export function useSceneHost(): HostValue | null {
  return React.use(HostContext);
}

/**
 * Wraps a lesson (`lesson-player.tsx`) or a lone scene (`WorldCanvas` makes
 * its own when there is none): one canvas for every scene inside.
 */
export function SceneHost({ children }: { children: React.ReactNode }) {
  const [store] = React.useState(
    () => new HostStore(typeof document === "undefined" ? null : makeHolder()),
  );
  const [tier, setTier] = React.useState<BoardTier | null>(null);
  const [drawable, setDrawable] = React.useState(true);
  React.useEffect(() => {
    setDrawable(canDraw3d());
    setTier(sceneTier());
  }, []);
  // Only whether the canvas exists yet: the lesson around it never
  // re-renders as scenes change hands.
  const wanted = React.useSyncExternalStore(
    store.subscribe,
    () => store.wanted,
    () => false,
  );
  const value = React.useMemo(
    () => ({ store, tier, drawable }),
    [store, tier, drawable],
  );
  return (
    <FiberProvider>
      <HostContext value={value}>
        {children}
        {store.holder && wanted && tier !== null && drawable
          ? createPortal(
              <SharedCanvas store={store} tier={tier} />,
              store.holder,
            )
          : null}
      </HostContext>
    </FiberProvider>
  );
}

function makeHolder() {
  const div = document.createElement("div");
  div.className = "scene-stage-canvas absolute inset-0";
  return div;
}
