/**
 * Runs progress saving for the whole app (mounted once in the shell):
 *
 *   - signed in: keeps progress on the account (`~/lib/progress/sync`), and
 *     has the service worker save the account's pages for offline;
 *   - signed out with an account's progress still on the phone (after
 *     `/sign-out`, or a session that ended): clears it and the service
 *     worker's saved pages, so the next person starts clean. Only when
 *     online: offline, a session that could not be refreshed is not a sign
 *     out (owner, 2026-12-04: accounts are required; there are no guests).
 */
import * as React from "react";
import { toast } from "sonner";

import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import {
  forgetSavedPages,
  savePrivatePages,
} from "~/lib/offline/forget-saved-pages";
import { SYNCED_USER_KEY } from "~/lib/progress/keys";

export function ProgressSync() {
  const session = useSession();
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

  // Signed in: the worker saves the pages behind the wall for offline (the
  // game's page, home) and the board's files, once an account is known on
  // this page; after a deploy it saves the board's new files.
  React.useEffect(() => {
    if (userId && navigator.onLine) savePrivatePages();
  }, [userId]);

  // Signed in with push on: the phone saved again once a day (2026-12-12).
  React.useEffect(() => {
    if (!userId || !navigator.onLine) return;
    void import("~/lib/push/push")
      .then(({ keepPushFresh }) => keepPushFresh(userId))
      .catch(() => {});
  }, [userId]);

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

  // Signed out with an account's progress on the phone: clear it.
  React.useEffect(() => {
    if (session.status !== "signed-out" || !navigator.onLine) return;
    if (!wasSignedIn.current && !window.localStorage.getItem(SYNCED_USER_KEY))
      return;
    const reload = wasSignedIn.current;
    wasSignedIn.current = false;
    forgetSavedPages();
    // This phone stops taking the signed-out account's pushes.
    void import("~/lib/push/push")
      .then(({ forgetPush }) => forgetPush())
      .catch(() => {});
    void Promise.all([
      import("~/lib/progress/sync"),
      // The next person on this phone gets a new device id; the account's
      // unsent events stay, tagged, for its next sign-in.
      import("~/lib/progress/events/outbox")
        .then(({ rotateDevice }) => rotateDevice())
        .catch(() => undefined),
    ]).then(([{ clearAccountProgress }]) => {
      clearAccountProgress();
      if (reload) window.location.reload();
    });
  }, [session.status]);

  return null;
}
