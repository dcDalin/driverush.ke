/**
 * Whose mark the top bar's brand slot shows a signed-in learner (product
 * team, 2026-12-05), from their passes (`my_tracks()`):
 *
 *   - no pass running, or only their own: the DriveRush logo;
 *   - one pass running, a school's: that school's logo;
 *   - more than one running: the pass switcher, a dropdown of the running
 *     passes (and the one in use, if it has ended), showing the one in use.
 *
 * A guest has no tracks, so the DriveRush logo.
 */
import type { Track } from "~/database/types";

export type NavBrand =
  | { kind: "driverush" }
  | { kind: "school"; track: Track }
  | { kind: "switcher"; chosen: Track; tracks: Track[] };

export function navBrand(tracks: readonly Track[]): NavBrand {
  const running = tracks.filter((t) => t.running);
  if (running.length > 1) {
    const chosen = tracks.find((t) => t.chosen) ?? running[0]!;
    const list = running.some((t) => t.track_id === chosen.track_id)
      ? running
      : [chosen, ...running];
    return { kind: "switcher", chosen, tracks: list };
  }
  const only = running[0];
  if (only?.school_id) return { kind: "school", track: only };
  return { kind: "driverush" };
}
