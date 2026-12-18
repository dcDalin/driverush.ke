/**
 * A theory scene's place on the page, and its gate: the scene stays hidden
 * behind the traffic-light loader until it is complete (every model, paint
 * and texture loaded, its shaders compiled, a frame drawn), then fades in
 * and only then may its clock run (`onReady`). If it cannot be drawn, it
 * shows its still picture instead (`fallback`).
 *
 * It does not own a canvas: the lesson has one (`scene-host.tsx`), which
 * this slot claims while its step is on screen and hands its scene to. A
 * step out of sight shows its still; shown again, it claims the canvas
 * back and its scene is set up afresh, reusing what the lesson already
 * loaded. A file that fails is asked for once more before the still shows.
 * Outside a lesson (a lone scene) it brings its own host.
 */
import { useProgress } from "@react-three/drei";
import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { useContextBridge } from "its-fine";
import * as React from "react";

import { analytics } from "~/lib/analytics";
import type { BoardTier } from "~/lib/board/quality";
import { markFirstSceneReady } from "~/lib/lesson/theory-offline";

import { forgetFailedFiles } from "./scene-canvas";
import { type Light, sceneRung, SKY } from "./scene-device";
import { SceneHost, useSceneHost } from "./scene-host";

export { canDraw3d, type Light, sceneTier } from "./scene-device";

/**
 * A scene gives up (its still picture shows) when its loading has stood
 * still this long: a slow line that is still bringing files in waits.
 */
const STALLED_MS = 20000;

/** A failed file is asked for again after this long, once. */
const RETRY_MS = 1500;

export type WorldCanvasProps = {
  /** For a screen reader: what the picture shows. */
  label: string;
  light?: Light;
  /**
   * The scene brings its own light and sky (the cabin's yard photo, which
   * lights it too): the canvas adds no sky, sun or haze of its own.
   */
  ownLight?: boolean;
  /** The scene is moving: draw every frame (else only on change). */
  live: boolean;
  /** Called once the scene is complete and shown. */
  onReady?: () => void;
  /** Called if the scene will not be drawn (no WebGL, or it gave up). */
  onFail?: () => void;
  /** Shown if the scene cannot be drawn or is not ready in time. */
  fallback?: React.ReactNode;
  className?: string;
  children: (tier: BoardTier) => React.ReactNode;
};

export function WorldCanvas(props: WorldCanvasProps) {
  const host = useSceneHost();
  if (host) return <SceneSlot {...props} />;
  return (
    <SceneHost>
      <SceneSlot {...props} />
    </SceneHost>
  );
}

let slotIds = 0;
let saidNoWebgl = false;

type Failure = "timeout" | "error" | "context_lost";

function SceneSlot({
  label,
  light = "day",
  ownLight = false,
  live,
  onReady,
  onFail,
  fallback,
  className,
  children,
}: WorldCanvasProps) {
  const { store, tier, drawable } = useSceneHost()!;
  const [id] = React.useState(() => ++slotIds);
  const frame = React.useRef<HTMLDivElement>(null);
  const mount = React.useRef<HTMLDivElement>(null);
  const owner = React.useSyncExternalStore(
    store.subscribe,
    () => store.owner === id,
    () => false,
  );
  const [state, setState] = React.useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const [attempt, setAttempt] = React.useState(0);
  const now = React.useRef({ state, attempt });
  now.current = { state, attempt };
  const Bridge = useContextBridge();

  // Its step on screen (one step at a time: the others are `hidden`).
  // Unknown until the browser looks: the server and the first pass draw
  // the loader, as before.
  const shown = useStepShown(frame);
  const wants = shown === true && drawable && tier !== null;
  // Took the canvas, then lost it to another scene still on screen (the
  // authoring preview shows every step): its still, until shown again.
  const [displaced, setDisplaced] = React.useState(false);
  const held = React.useRef(false);

  React.useEffect(() => {
    if (!wants || state === "failed" || !mount.current) return;
    setDisplaced(false);
    store.take(id, mount.current);
  }, [wants, state, store, id]);
  React.useEffect(() => {
    if (owner) {
      held.current = true;
      return;
    }
    // Out of sight or taken: set up afresh when it is back.
    setState((s) => (s === "failed" ? s : "loading"));
    if (held.current && wants) setDisplaced(true);
    held.current = false;
    // `wants` is read as it is when the canvas goes, not followed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner]);
  React.useEffect(() => {
    if (!wants) setDisplaced(false);
  }, [wants]);
  React.useEffect(() => () => store.release(id), [store, id]);
  React.useEffect(() => {
    if (state === "failed") store.release(id);
  }, [state, store, id]);

  React.useEffect(() => {
    if (state === "ready") onReady?.();
    if (state === "failed" || !drawable) onFail?.();
  }, [state, drawable, onReady, onFail]);
  React.useEffect(() => {
    if (drawable || saidNoWebgl) return;
    saidNoWebgl = true;
    analytics.sceneLoadFailed({ reason: "no_webgl" });
  }, [drawable]);

  // When this try began, for `scene_loaded`'s wait.
  const began = React.useRef(0);
  React.useEffect(() => {
    if (owner && state === "loading") began.current = performance.now();
  }, [owner, state, attempt]);

  const fail = React.useCallback(
    (reason: Failure, url?: string) => {
      setState("failed");
      if (tier) analytics.sceneLoadFailed({ reason, tier, url });
    },
    [tier],
  );

  const retry = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(retry.current), []);
  const ready = React.useCallback(
    (first: boolean) => {
      if (now.current.state !== "loading" || !tier) return;
      setState("ready");
      markFirstSceneReady();
      analytics.sceneLoaded({
        ms: Math.round(performance.now() - began.current),
        tier,
        rung: sceneRung(tier),
        first,
        retried: now.current.attempt > 0,
      });
    },
    [tier],
  );
  const failed = React.useCallback(
    (error: unknown, lost: boolean) => {
      const urls = forgetFailedFiles(error);
      if (now.current.state === "failed") return;
      if (now.current.attempt === 0) {
        // Once more, after a breath: a dropped file on a weak line, or a
        // new surface after the phone took the old one.
        setState("loading");
        window.clearTimeout(retry.current);
        retry.current = window.setTimeout(
          () => setAttempt((n) => n + 1),
          lost ? 0 : RETRY_MS,
        );
        return;
      }
      fail(lost ? "context_lost" : "error", urls[0]);
    },
    [fail],
  );

  // Every file that arrives (drei's `useProgress` store, which hears
  // three's loaders; listened to, not rendered from) resets the wait, and
  // a hidden tab (which draws no frames) does not count it at all.
  React.useEffect(() => {
    if (state !== "loading" || !owner) return;
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      timer = window.setTimeout(() => fail("timeout"), STALLED_MS);
    };
    wait();
    const unhear = useProgress.subscribe(wait);
    document.addEventListener("visibilitychange", wait);
    return () => {
      unhear();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [state, attempt, owner, fail]);

  // The scene, handed to the lesson's canvas each render while it holds it,
  // with this block's contexts carried in (`useContextBridge`).
  React.useLayoutEffect(() => {
    if (!owner || tier === null || state === "failed") return;
    store.set(id, {
      key: `${id}:${attempt}`,
      label,
      light,
      ownLight,
      playing: live && state === "ready",
      shown: state === "ready",
      scene: <Bridge>{children(tier)}</Bridge>,
      onReady: ready,
      onError: failed,
    });
  });

  const sky = SKY[light];
  const still = state === "failed" || !drawable || shown === false || displaced;
  return (
    <div
      ref={frame}
      // ph-no-capture: replays leave 3D out (`posthog.ts`).
      className={cn("ph-no-capture relative overflow-hidden", className)}
      role="img"
      aria-label={label}
      style={
        still
          ? undefined
          : { background: `linear-gradient(${sky.top}, ${sky.bottom})` }
      }
    >
      {still ? (
        (fallback ??
        (drawable && state === "failed" ? (
          <div className="absolute inset-0 grid place-items-center gap-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              The scene did not load.
            </p>
            <Button
              variant="paper"
              onClick={() => {
                setState("loading");
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          </div>
        ) : null))
      ) : (
        <>
          <div ref={mount} className="absolute inset-0" />
          {state === "loading" ? (
            <div className="absolute inset-0 grid place-items-center bg-surface/70">
              <LoadingPanel label="Setting up the scene" size="md" />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * Whether the step this slot sits in is on screen: false while its
 * `[data-block]` is `hidden`, true outside a lesson; null until the
 * browser has looked.
 */
function useStepShown(
  frame: React.RefObject<HTMLDivElement | null>,
): boolean | null {
  const [shown, setShown] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const step = el.closest("[data-block]");
    const check = () => setShown(!step?.hasAttribute("hidden"));
    check();
    if (!step) return;
    const watch = new MutationObserver(check);
    watch.observe(step, { attributes: true, attributeFilter: ["hidden"] });
    return () => watch.disconnect();
  }, [frame]);
  return shown;
}
