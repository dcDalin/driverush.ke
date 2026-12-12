/**
 * Counts a nudge's open on the page it lands on (`nudge_opened`, the
 * nudges' measure: which kinds bring learners back) and takes
 * `?nudge=&ch=` off the address, so a reload, a share or a bookmark does
 * not count it again. Called once, from the root.
 */
import * as React from "react";
import { useLocation } from "react-router";

import { analytics } from "~/lib/analytics";

import { NUDGE_PARAMS } from "./params";

/** The nudge a landing address carries, if any. */
export function nudgeOf(
  search: string,
): { kind: string; channel: string } | null {
  const params = new URLSearchParams(search);
  const kind = params.get("nudge");
  if (!kind || !/^[a-z_]{2,40}$/.test(kind)) return null;
  const ch = params.get("ch") ?? "";
  return { kind, channel: /^[a-z]{2,12}$/.test(ch) ? ch : "unknown" };
}

/** `search` without the nudge's parameters (`""` when nothing is left). */
export function withoutNudge(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of NUDGE_PARAMS) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}

export function useNudgeOpened() {
  const location = useLocation();
  const counted = React.useRef<string | null>(null);
  React.useEffect(() => {
    const nudge = nudgeOf(location.search);
    if (!nudge || counted.current === location.key) return;
    counted.current = location.key;
    analytics.nudgeOpened({ ...nudge, path: location.pathname });
    // The address only: the router's own state (and the page) stay as they are.
    const { pathname, search, hash } = window.location;
    window.history.replaceState(
      window.history.state,
      "",
      `${pathname}${withoutNudge(search)}${hash}`,
    );
  }, [location]);
}
