/**
 * The theory course on a phone with no connection.
 *
 * Lessons are code: each is its own small built file, and what a learner
 * does is kept on the phone (the `theory` store, the events' outbox) and
 * sent when the phone is back online. So the only thing a lesson needs
 * from the network is its files, once. The first time the course is opened,
 * the service worker is asked to save all of them (`saveTheory` in
 * `public/sw.js`), with the course's routes, and answers when it has.
 *
 * Not on a phone that asked to save data, or on 2G or 3G: there a lesson
 * is saved when it is opened, like any page.
 *
 * Not at once either: the save is some 17 MB, and the scene on screen needs
 * its own files first. The worker is asked once the page's first 3D scene
 * is ready (`markFirstSceneReady`, called by the scene's canvas), or 10 s
 * after the page opened when no scene says so, and then only when the
 * browser is idle.
 */
import * as React from "react";

import {
  lessonPath,
  MISTAKES_PATH,
  REVIEW_PATH,
  roadTestPath,
  THEORY_COURSE,
  THEORY_PATH,
} from "~/content/theory/course";
import { THEORY_SAVED_KEY } from "~/lib/offline/forget-saved-pages";

/** The build whose lessons are saved on this phone. */
const SAVED_KEY = THEORY_SAVED_KEY;

/** How long a page waits for its first scene before saving anyway. */
export const FIRST_SCENE_WAIT_MS = 10_000;

let firstSceneReady = false;
const sceneWaiters = new Set<() => void>();

/**
 * The page's first 3D scene is on screen with its files: the course may
 * now be saved behind it. Once per page load; later calls do nothing.
 */
export function markFirstSceneReady(): void {
  if (firstSceneReady) return;
  firstSceneReady = true;
  for (const waiter of [...sceneWaiters]) waiter();
  sceneWaiters.clear();
}

type IdleGlobal = {
  requestIdleCallback?: (
    run: () => void,
    options?: { timeout: number },
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
};

/** `run` when the browser is idle (or soon, where it cannot say). */
function onIdle(run: () => void): () => void {
  const idle = globalThis as IdleGlobal;
  if (idle.requestIdleCallback && idle.cancelIdleCallback) {
    const cancel = idle.cancelIdleCallback;
    const handle = idle.requestIdleCallback(run, { timeout: 5_000 });
    return () => cancel(handle);
  }
  const timer = setTimeout(run, 1);
  return () => clearTimeout(timer);
}

/**
 * `run` once the page's first scene is ready, or `waitMs` from now if none
 * says so, and then when the browser is idle. Returns a cancel.
 */
export function afterFirstScene(
  run: () => void,
  waitMs = FIRST_SCENE_WAIT_MS,
): () => void {
  let done = false;
  let cancelIdle: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = () => {
    if (done || cancelIdle) return;
    sceneWaiters.delete(go);
    clearTimeout(timer);
    cancelIdle = onIdle(() => {
      if (done) return;
      done = true;
      run();
    });
  };
  if (firstSceneReady) {
    go();
  } else {
    sceneWaiters.add(go);
    timer = setTimeout(go, waitMs);
  }
  return () => {
    done = true;
    sceneWaiters.delete(go);
    clearTimeout(timer);
    cancelIdle?.();
  };
}

type Connection = { saveData?: boolean; effectiveType?: string };

/**
 * A phone that asked to save data, or on 2G or 3G: every byte is the
 * learner's, so the whole course is not fetched ahead.
 */
export function slowConnection(): boolean {
  if (typeof navigator === "undefined") return false;
  const connection = (navigator as Navigator & { connection?: Connection })
    .connection;
  if (connection?.saveData) return true;
  const type = connection?.effectiveType;
  return type === "slow-2g" || type === "2g" || type === "3g";
}

/** The build the page is running: what the routes are kept under. */
function buildVersion(): string | undefined {
  return (window as { __reactRouterManifest?: { version?: string } })
    .__reactRouterManifest?.version;
}

/**
 * One page of each kind in the course. Every lesson is the same route, so
 * one lesson's answer opens them all.
 */
export function theoryRoutePaths(): string[] {
  const chapter = THEORY_COURSE.chapters[0];
  const lesson = chapter?.lessons[0];
  return [
    THEORY_PATH,
    REVIEW_PATH,
    MISTAKES_PATH,
    ...(chapter ? [roadTestPath(chapter)] : []),
    ...(chapter && lesson ? [lessonPath(chapter, lesson)] : []),
  ];
}

function readSaved(): boolean {
  try {
    const version = buildVersion();
    return Boolean(version) && localStorage.getItem(SAVED_KEY) === version;
  } catch {
    return false;
  }
}

const subscribeOnline = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

/** Whether the phone has a connection (true on the server). */
export function useOnline(): boolean {
  return React.useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * Asks the service worker to save the course, once per page, and says
 * whether this build's lessons are on the phone.
 */
export function useTheoryOffline(): { saved: boolean; online: boolean } {
  const online = useOnline();
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    // This build's course is on the phone already: nothing to ask the
    // worker, whose save renders the course page on the server again.
    if (readSaved()) {
      setSaved(true);
      return;
    }
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    if (slowConnection()) return;
    let gone = false;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; saved?: boolean } | null;
      // "Not saved" is no news when the phone is offline or saving data:
      // what was saved before is still there.
      if (data?.type !== "theory-saved" || gone || !data.saved) return;
      setSaved(true);
      try {
        const version = buildVersion();
        if (version) localStorage.setItem(SAVED_KEY, version);
      } catch {
        // Storage blocked: the worker still has the files.
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    // Behind the first scene: its own files come first.
    const cancel = afterFirstScene(() => {
      void navigator.serviceWorker.ready
        .then((registration) => {
          if (gone) return;
          registration.active?.postMessage({
            type: "theory",
            version: buildVersion(),
            paths: theoryRoutePaths(),
          });
        })
        .catch(() => {
          // No worker only means no offline copy.
        });
    });
    return () => {
      gone = true;
      cancel();
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);

  return { saved, online };
}
