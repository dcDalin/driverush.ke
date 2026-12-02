/**
 * Runs progress saving for the whole app (mounted once in the shell):
 *
 *   - signed in: keeps progress on the account (`~/lib/progress/sync`);
 *   - signed out after being signed in: clears the phone and reloads, so the
 *     next person starts clean;
 *   - a guest: once per visit, a quiet toast that their progress lasts
 *     the visit (never during a lesson: it waits for the course page),
 *     the first time they make some (or at once if progress from before
 *     accounts is waiting), with a button that opens the sign-in sheet.
 */
import * as React from "react";
import { toast } from "sonner";

import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import { LEGACY_KEY, PROGRESS_KEYS } from "~/lib/progress/keys";

const NUDGED_KEY = "driverush:nudged";
const WATCH_EVERY_MS = 3000;

function snapshot() {
  return Object.values(PROGRESS_KEYS)
    .map((key) => window.localStorage.getItem(key) ?? "")
    .join("\u0000");
}

export function ProgressSync() {
  const session = useSession();
  const show = useSignInSheet((s) => s.show);
  const userId = session.status === "signed-in" ? session.user.id : null;
  const entitlement = useEntitlement();
  const own = entitlement?.own_track_id ?? null;
  const chosen = entitlement?.chosen_track_id ?? own;
  const writable = entitlement?.writable ?? true;
  const wasSignedIn = React.useRef(false);

  // Signed in: sync, once the account's tracks are known; again whenever the
  // learner changes track (the pass switcher, a new pass).
  React.useEffect(() => {
    if (!userId) return;
    wasSignedIn.current = true;
    if (!own || !chosen) return;
    let stop: (() => void) | undefined;
    let live = true;
    void import("~/lib/progress/sync").then(({ startProgressSync }) => {
      if (!live) return;
      stop = startProgressSync(
        userId,
        { own, chosen, writable },
        ({ reloading, downloaded }) => {
          if (!reloading && downloaded === 0) return;
          toast.success("Your saved progress is on this phone.");
        },
      );
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [userId, own, chosen, writable]);

  // Signed in: send practice events. Started as soon as the learner is known
  // (not waiting for their passes), so its code is loaded before a signal
  // drops. Events that could not reach the outbox wait in localStorage.
  React.useEffect(() => {
    if (!userId) return;
    let live = true;
    let stop: (() => void) | undefined;
    void import("~/lib/progress/events/flush-triggers")
      .then(({ startEventFlush }) => {
        if (live) stop = startEventFlush(userId);
      })
      .catch(() => {
        // Offline before the code arrived: the next page load starts it.
      });
    return () => {
      live = false;
      stop?.();
    };
  }, [userId]);

  // Signed out after being signed in: clear the phone.
  React.useEffect(() => {
    if (session.status !== "signed-out" || !wasSignedIn.current) return;
    wasSignedIn.current = false;
    void Promise.all([
      import("~/lib/progress/sync"),
      // The next person on this phone gets a new device id; the account's
      // unsent events stay, tagged, for its next sign-in.
      import("~/lib/progress/events/outbox")
        .then(({ rotateDevice }) => rotateDevice())
        .catch(() => undefined),
    ]).then(([{ clearAccountProgress }]) => {
      clearAccountProgress();
      window.location.reload();
    });
  }, [session.status]);

  // A guest: nudge once per visit.
  React.useEffect(() => {
    if (session.status !== "signed-out") return;
    if (window.sessionStorage.getItem(NUDGED_KEY)) return;
    const nudge = (message: string) => {
      window.sessionStorage.setItem(NUDGED_KEY, "1");
      toast(message, {
        duration: 10000,
        action: { label: "Save it", onClick: () => show("save-progress") },
      });
    };
    if (window.localStorage.getItem(LEGACY_KEY)) {
      nudge(
        "Your progress from before is kept. Sign in to save it to your account.",
      );
      return;
    }
    const start = snapshot();
    const timer = window.setInterval(() => {
      if (snapshot() === start) return;
      // Never in the middle of a lesson, a review or a road test: it would
      // cover the lesson's bar at the first moment of delight. It waits
      // for the course page, or any other page.
      if (/^\/theory\/./.test(window.location.pathname)) return;
      window.clearInterval(timer);
      // True to the rule (`guest-visit.ts`): a guest's progress lasts the
      // visit.
      nudge("Saved on this device for this visit. Sign in to keep it.");
    }, WATCH_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [session.status, show]);

  return null;
}
