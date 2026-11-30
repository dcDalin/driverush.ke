/**
 * The database counts a learner's board as the app does (owner,
 * 2026-11-30): for every seeded learner's track, the summary's levels done,
 * readiness and next level equal `doneCount`, `readiness` and `nextLevel`
 * from `app/lib/board/curriculum.ts` run on the board the phone saved. The
 * seed's saved boards match its practice events, so the two must agree.
 * Needs the local stack with a seed (`npm run db:reset` or `npm run db:seed`).
 */
import { describe, expect, it } from "vitest";

import {
  type CourseProgress,
  doneCount,
  nextLevel,
  readiness,
} from "~/lib/board/curriculum";

import { serviceClient } from "./helpers";

type Saved = { json?: { state?: CourseProgress } };

describe("board progress in the database", () => {
  it("matches the app's own count for every seeded learner", async () => {
    const db = serviceClient();
    const { data: people } = await db
      .from("profiles")
      .select("id, email")
      .like("email", "%@learner.test");
    const emails = new Map((people ?? []).map((p) => [p.id, p.email]));
    const { data: boards, error } = await db
      .from("learner_progress")
      .select("user_id, track_id, data")
      .eq("store", "board")
      .in("user_id", [...emails.keys()]);
    expect(error).toBeNull();
    expect(boards?.length).toBeGreaterThan(0);

    const ids = (boards ?? []).map((b) => b.track_id);
    const { data: summaries } = await db
      .from("learner_track_summary")
      .select("track_id, levels_done, readiness, next_level_id")
      .in("track_id", ids);
    const byTrack = new Map((summaries ?? []).map((s) => [s.track_id, s]));

    for (const board of boards ?? []) {
      const state = (board.data as Saved).json?.state;
      if (!state) continue;
      const saved: CourseProgress = {
        learned: state.learned ?? [],
        bestStars: state.bestStars ?? {},
      };
      const done = doneCount(saved);
      const where = `${emails.get(board.user_id)} on ${board.track_id}`;
      expect(byTrack.get(board.track_id), where).toMatchObject({
        levels_done: done,
        readiness: readiness(saved),
        next_level_id: nextLevel(saved).id,
      });
    }
  });
});
