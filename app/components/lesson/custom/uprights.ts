/**
 * What stands up on a stage, for its 3D picture (`scene3d/stage-3d.tsx`).
 *
 * A scene is written once, as the 2.5D drawing (`iso-stage.tsx`). Each
 * thing that stands up in it (a car, a person, a tree, a sign, a raised
 * kerb, or any other upright drawing) puts itself on its stage's list here,
 * with the element it is drawn in. The 3D picture reads the list, and reads
 * where each element is on the flat every frame, so whatever moves it (a
 * track, a CSS animation, a strip that scrolls) moves the model too. The
 * drawing stays underneath, still animating, as the picture shown before the
 * 3D is ready and on a phone that has no 3D.
 *
 * Nothing here imports three.js.
 */
import * as React from "react";

import type { Track } from "./use-tracks";

/** What a thing is, for the 3D picture. */
export type Three =
  /** One of the models (`scene3d/models.gen.ts`): a tree, a person, a house. */
  | { kind: "model"; name: string; heading: number; size?: number }
  /** A board car; `track` (from `tracks.facing`) says how it heads as it moves. */
  | {
      kind: "vehicle";
      name: string;
      heading: number;
      track?: Track;
      braking?: boolean;
    }
  | { kind: "boda"; heading: number; braking?: boolean }
  | { kind: "sign"; sign: "stop" | "give-way"; size: number }
  /** Any other upright drawing, shown as itself standing at its spot. */
  | { kind: "billboard" }
  /** A raised part of the ground: a kerb, a pavement, an island. */
  | {
      kind: "block";
      x: number;
      y: number;
      w: number;
      h: number;
      z: number;
      fill: string;
      side: string;
    };

export type Upright = Three & {
  id: string;
  /** The element it is drawn in: where it is on the flat. */
  el: SVGGraphicsElement;
};

export class UprightStore {
  private items = new Map<string, Upright>();
  private listeners = new Set<() => void>();
  private snapshot: Upright[] = [];

  set(item: Upright) {
    this.items.set(item.id, item);
    this.changed();
  }

  delete(id: string) {
    if (this.items.delete(id)) this.changed();
  }

  private changed() {
    this.snapshot = [...this.items.values()];
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  list = () => this.snapshot;
}

export const UprightContext = React.createContext<UprightStore | null>(null);

/**
 * Puts a thing on its stage's list while it is drawn. `three: false` keeps
 * it off (a drawing inside something that is already on the list).
 */
export function useUpright(
  ref: React.RefObject<SVGGraphicsElement | null>,
  three: Three | false,
) {
  const store = React.useContext(UprightContext);
  const id = React.useId();
  // Everything but the track, which is compared by identity.
  const track = three && three.kind === "vehicle" ? three.track : undefined;
  const key = three ? JSON.stringify({ ...three, track: undefined }) : "off";
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!store || !three || !el) return;
    store.set({ ...three, id, el });
    return () => store.delete(id);
    // `key` and `track` stand for `three`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, id, key, track, ref]);
}

/** Inside an upright drawing: its parts are not things of their own. */
export const InsideUpright = React.createContext(false);
