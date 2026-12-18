/**
 * Whether the browser says it is online. A hint only: a captive portal or a
 * dead signal can say "online" (the event queue decides by the answer it
 * gets). Used to say "you're offline", to hold back changes and live
 * re-reads, and to re-read once the connection is back.
 */
import * as React from "react";
import { toast } from "sonner";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export function useOnline(): boolean {
  return React.useSyncExternalStore(subscribe, isOnline, () => true);
}

/**
 * Before sending a change: offline, it is never queued (an add or a release
 * must not happen hours later without the person seeing it). Says so.
 */
export function refuseOffline(): boolean {
  if (isOnline()) return false;
  toast.error("You're offline. Connect to save this change.");
  return true;
}
