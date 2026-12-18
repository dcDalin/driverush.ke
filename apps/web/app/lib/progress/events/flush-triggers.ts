/**
 * When the phone sends its practice events (owner, 2026-11-30): at start, 30
 * seconds after the last practice, when the page is hidden or left, and when
 * the connection comes back. Nothing runs while nothing is waiting, and a
 * send that fails waits its turn (`outbox.ts` backs off). Only for the
 * signed-in learner, through the browser's own Supabase client: no server of
 * ours in the path.
 */
import { loadClient } from "~/lib/auth/session";

import { EVENTS_QUEUED, VISIT_ID_KEY } from "./emit";
import { claimGuestEvents, flushEvents, takeSpill } from "./outbox";

const AFTER_PRACTICE_MS = 30_000;

let activeRun: ((force: boolean) => Promise<void>) | null = null;

/** Sends what is waiting now, giving up after `timeoutMs` (sign-out, a track switch). */
export async function flushEventsNow(timeoutMs = 3000) {
  if (!activeRun) return;
  await Promise.race([
    activeRun(true),
    new Promise((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export function startEventFlush(userId: string): () => void {
  let stopped = false;
  let running: Promise<void> | null = null;
  let timer: number | undefined;

  const later = (ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void run(false), Math.max(1000, ms));
  };

  const run = (force: boolean): Promise<void> => {
    if (stopped) return Promise.resolve();
    running ??= (async () => {
      try {
        const client = await loadClient();
        const { data } = await client.auth.getSession();
        // Signed out, or another account: those events wait for their owner.
        if (stopped || data.session?.user.id !== userId) return;
        // Practice from before the first sync finished was kept as a guest's.
        const visit = window.sessionStorage.getItem(VISIT_ID_KEY);
        if (visit) await claimGuestEvents(userId, visit);
        const result = await flushEvents(client, userId, { force });
        if (result.state === "failed") later(result.retryAt - Date.now());
        else if (result.state === "waiting") later(result.until - Date.now());
        else if (result.state === "sent" && result.left > 0)
          later(AFTER_PRACTICE_MS);
      } catch {
        later(AFTER_PRACTICE_MS);
      } finally {
        running = null;
      }
    })();
    return running;
  };

  const onQueued = () => later(AFTER_PRACTICE_MS);
  const onOnline = () => void run(true);
  const onHide = () => {
    if (document.visibilityState === "hidden") void run(false);
  };

  activeRun = run;
  // This visit's guest practice becomes theirs; then send what waits.
  void (async () => {
    try {
      await takeSpill();
      const visit = window.sessionStorage.getItem(VISIT_ID_KEY);
      if (visit) await claimGuestEvents(userId, visit);
    } catch {
      // Storage blocked: nothing to claim.
    }
    await run(false);
  })();
  window.addEventListener(EVENTS_QUEUED, onQueued);
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", onHide);

  return () => {
    stopped = true;
    if (activeRun === run) activeRun = null;
    window.clearTimeout(timer);
    window.removeEventListener(EVENTS_QUEUED, onQueued);
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", onHide);
  };
}
