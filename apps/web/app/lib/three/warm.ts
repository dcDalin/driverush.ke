/**
 * Fetching the 3D ahead, in the background, so Start opens a board or a
 * scene with no wait: the 3D code (three, R3F, drei, Rapier), Rapier's
 * WebAssembly compiled, and the next car or scene's files, all into the same
 * caches the scene reads (`useModel.preload`, `useSturdyTexture.preload`).
 *
 * Polite by rule (owner, 2026-12-04: offline first, fast on normal phones):
 *  - only once the page is idle (`requestIdleCallback`, or a timeout where
 *    Safari has none), never on the critical path;
 *  - never on data saver or a 2G line: those learners pay for every byte,
 *    and get the still pictures instead;
 *  - never while a drive or a scene is live, so it never steals a frame.
 *
 * This file imports no three.js itself: it runs on pages in the main bundle
 * and only `import()`s the 3D, so nothing 3D lands in the first load.
 */

type Connection = { saveData?: boolean; effectiveType?: string };

/** True where fetching ahead would cost the learner: data saver, a 2G line. */
export function shouldSkipWarm(): boolean {
  if (typeof navigator === "undefined") return true;
  const connection = (navigator as Navigator & { connection?: Connection })
    .connection;
  if (connection?.saveData) return true;
  return /(^|-)2g$/.test(connection?.effectiveType ?? "");
}

let live = 0;
/** A drive or a scene is running: warming waits. Returns the undo. */
export function holdWarm(): () => void {
  live += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    live -= 1;
  };
}

/**
 * Runs `run` once the page is idle (and no drive or scene is live).
 * Returns the undo.
 */
export function whenIdle(run: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const go = () => {
    if (live > 0) {
      handle = schedule();
      return;
    }
    run();
  };
  // Safari has no requestIdleCallback: a short timeout stands in.
  const idle = typeof window.requestIdleCallback === "function";
  const schedule = (): number =>
    idle
      ? window.requestIdleCallback(go, { timeout: 8000 })
      : window.setTimeout(go, 2500);
  let handle = schedule();
  return () => {
    if (idle) window.cancelIdleCallback(handle);
    else window.clearTimeout(handle);
  };
}

const ENGAGED = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/**
 * Runs `run` once the visitor first does something on the page (a tap, a
 * key, a scroll), then idle. A page that only opened, a crawler or a speed
 * test, never pays for the 3D: on the Board page its warm-up was most of the
 * main thread's work right after load. Returns the undo.
 */
export function whenEngaged(run: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  let stopIdle: (() => void) | null = null;
  const go = () => {
    off();
    stopIdle = whenIdle(run);
  };
  const off = () =>
    ENGAGED.forEach((type) => window.removeEventListener(type, go));
  ENGAGED.forEach((type) =>
    window.addEventListener(type, go, { once: true, passive: true }),
  );
  return () => {
    off();
    stopIdle?.();
  };
}

const started = new Set<string>();
/** Runs `task` once per key, when idle, unless warming would cost the learner. */
export function warm(key: string, task: () => Promise<unknown>): () => void {
  if (started.has(key) || shouldSkipWarm()) return () => {};
  return whenIdle(() => {
    if (started.has(key)) return;
    started.add(key);
    // A failed warm-up costs nothing: the page asks again when it is opened.
    task().catch(() => started.delete(key));
  });
}

/** Rapier's WebAssembly, compiled once (the scenes and the board share it). */
export function warmPhysics(): () => void {
  return warm("physics", () =>
    import("@dimforge/rapier3d-compat").then((rapier) => rapier.init()),
  );
}

/** The board game's 3D code and physics. */
export function warmBoard(): () => void {
  const stops = [
    warm("board", () => import("~/components/board/board-table")),
    warmPhysics(),
  ];
  return () => stops.forEach((stop) => stop());
}

/** The lesson scenes' 3D code and physics. */
export function warmScenes(): () => void {
  const stops = [
    warm("scenes", () => import("~/components/lesson/world3d/scene-stage")),
    warmPhysics(),
  ];
  return () => stops.forEach((stop) => stop());
}

/**
 * Models and pictures a page will need next (the next level's car, the next
 * block's scene). Loads them into R3F's cache, the same one the scene reads.
 */
export function warmFiles(
  models: readonly string[],
  pictures: readonly string[] = [],
) {
  const key = `files:${[...models, ...pictures].join(",")}`;
  return warm(key, async () => {
    const [{ useModel }, { useSturdyTexture }] = await Promise.all([
      import("./use-model"),
      import("@workspace/board-3d/use-sturdy-texture"),
    ]);
    for (const url of models) useModel.preload(url);
    for (const url of pictures) useSturdyTexture.preload(url);
  });
}
