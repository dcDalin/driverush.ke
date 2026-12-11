/**
 * Pen test: progress tracks and private declines, through the real API as
 * each persona (owner, 2026-11-30: one progress per pass).
 *
 *   - a learner saves progress only to their own tracks, only the board on
 *     a school track, and nothing on a school track whose pass has ended;
 *   - a learner cannot choose another learner's track;
 *   - a school never reads a learner's "no thanks", nor another school's
 *     board for a learner enrolled with both.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Json } from "~/database/types";

import {
  type Client,
  endTrackPasses,
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
  tracksOf,
} from "../db/helpers";
import { remixFields } from "../routes/harness";
import {
  makeAccount,
  newSchool,
  postSchool,
  rawPost,
  stubNetwork,
  takePayments,
} from "./support";

beforeAll(() => {
  stubNetwork();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const boardOf = (done: string[]): Json => ({
  json: { state: { done }, version: 1 },
});
/** A board with these levels read, as the app saves it. */
const learnedOf = (learned: string[]): Json => ({
  json: { state: { learned, bestStars: {} }, version: 1 },
});

function save(
  db: Client,
  row: { user_id: string; track_id: string; store: string; data: Json },
) {
  return db
    .from("learner_progress")
    .upsert({ ...row, version: 1 } as never, { onConflict: "track_id,store" });
}

async function learner(label: string) {
  const account = await makeAccount(label);
  const db = await signInWithPassword(account.email);
  const tracks = await tracksOf(account.id);
  return { ...account, db, own: tracks.find((t) => t.school_id === null)! };
}

describe("saving progress through the API", () => {
  let heltz = "";
  let cbd = "";

  beforeAll(async () => {
    heltz = await schoolIdBySlug("heltz");
    cbd = await seededBranchId("heltz", "Nairobi CBD");
  });

  it("a learner cannot write a board onto another learner's track", async () => {
    const me = await learner("sec-trk-me");
    const victim = await learner("sec-trk-victim");
    for (const userId of [me.id, victim.id]) {
      const { error } = await save(me.db, {
        user_id: userId,
        track_id: victim.own.id,
        store: "board",
        data: boardOf(["hacked"]),
      });
      expect(error, `as user ${userId === me.id ? "me" : "victim"}`).not.toBe(
        null,
      );
    }
    const { count } = await serviceClient()
      .from("learner_progress")
      .select("track_id", { count: "exact", head: true })
      .eq("track_id", victim.own.id);
    expect(count).toBe(0);
  });

  it("a learner saves the board on their running school track, but nothing else there", async () => {
    const me = await learner("sec-trk-shared");
    await payThroughSchool(me.id, heltz, cbd);
    const school = (await tracksOf(me.id)).find((t) => t.school_id === heltz)!;

    const board = await save(me.db, {
      user_id: me.id,
      track_id: school.id,
      store: "board",
      data: boardOf(["l1"]),
    });
    expect(board.error, "the board on a running school track").toBeNull();

    const streak = await save(me.db, {
      user_id: me.id,
      track_id: school.id,
      store: "streak",
      data: { json: { days: 99 } },
    });
    expect(streak.error, "a shared store on a school track").not.toBeNull();

    const own = await save(me.db, {
      user_id: me.id,
      track_id: me.own.id,
      store: "streak",
      data: { json: { days: 3 } },
    });
    expect(own.error, "a shared store on the own track").toBeNull();
  });

  it("a learner cannot change the board of their own school track once its pass ended", async () => {
    const me = await learner("sec-trk-ended");
    await payThroughSchool(me.id, heltz, cbd);
    const school = (await tracksOf(me.id)).find((t) => t.school_id === heltz)!;
    await save(me.db, {
      user_id: me.id,
      track_id: school.id,
      store: "board",
      data: boardOf(["l1"]),
    });
    await endTrackPasses(school.id);

    const { error } = await save(me.db, {
      user_id: me.id,
      track_id: school.id,
      store: "board",
      data: boardOf(["l1", "l2", "l3"]),
    });
    expect(error).not.toBeNull();
    const { data } = await me.db
      .from("learner_progress")
      .select("data")
      .eq("track_id", school.id)
      .eq("store", "board")
      .single();
    expect(data?.data).toEqual(boardOf(["l1"]));
  });

  it("a learner cannot choose another learner's track", async () => {
    const me = await learner("sec-trk-chooser");
    const other = await learner("sec-trk-chosen");
    const { error } = await me.db.rpc("choose_track", {
      p_track_id: other.own.id,
    });
    expect(error?.code).toBe("42501");
  });
});

describe("what a school reads", () => {
  it("a school owner never reads a learner's declines", async () => {
    const school = await newSchool("declines");
    await takePayments(school.schoolId);
    const me = await learner("sec-trk-decliner");
    await postSchool(
      school.schoolId,
      rawPost(
        `/school/${school.schoolId}`,
        Object.entries(
          remixFields({
            intent: "add-student",
            email: me.email,
            branchId: school.branchId,
          }),
        ),
        school.ownerCookie,
      ),
    );
    const { data: link } = await serviceClient()
      .from("school_student_links")
      .select("id")
      .eq("school_id", school.schoolId)
      .eq("email", me.email)
      .single();
    const declined = await me.db.rpc("learner_decline_school_link", {
      p_link_id: link!.id,
    });
    expect(declined.error).toBeNull();
    const { count } = await serviceClient()
      .from("school_invite_declines")
      .select("link_id", { count: "exact", head: true })
      .eq("link_id", link!.id);
    expect(count, "the decline is kept").toBe(1);

    const owner = await signInWithPassword(school.owner.email);
    const { data, error } = await owner
      .from("school_invite_declines")
      .select("*");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    // The learner reads their own.
    const mine = await me.db.from("school_invite_declines").select("link_id");
    expect(mine.data).toEqual([{ link_id: link!.id }]);
  });

  it("a school owner sees only their own school's board for a learner enrolled with two", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const topgear = await schoolIdBySlug("topgear");
    const me = await learner("sec-trk-two");
    await payThroughSchool(
      me.id,
      heltz,
      await seededBranchId("heltz", "Nairobi CBD"),
    );
    await payThroughSchool(
      me.id,
      topgear,
      await seededBranchId("topgear", "Thika Road"),
      600,
    );
    const tracks = await tracksOf(me.id);
    const heltzTrack = tracks.find((t) => t.school_id === heltz)!;
    const topgearTrack = tracks.find((t) => t.school_id === topgear)!;
    for (const [track, done] of [
      [heltzTrack.id, ["lv:kerbs"]],
      [topgearTrack.id, ["lv:kerbs", "lv:stops", "lv:parking-zone"]],
    ] as const) {
      const { error } = await save(me.db, {
        user_id: me.id,
        track_id: track,
        store: "board",
        data: learnedOf([...done]),
      });
      expect(error).toBeNull();
    }

    for (const [ownerEmail, schoolId, track, done] of [
      ["owner@heltz.test", heltz, heltzTrack.id, 1],
      ["owner@topgear.test", topgear, topgearTrack.id, 3],
    ] as const) {
      const owner = await signInWithPassword(ownerEmail);
      const { data, error } = await owner.rpc("school_student_progress", {
        p_school_id: schoolId,
      });
      expect(error).toBeNull();
      const rows = (data ?? []).filter((r) => r.user_id === me.id);
      expect(rows, ownerEmail).toHaveLength(1);
      expect(rows[0]!.track_id).toBe(track);
      // Its own track's board only: Heltz 1 level, Top Gear 3.
      expect(rows[0]!.levels_done, ownerEmail).toBe(done);
      // And never the other school's learners through its id.
      const other = await owner.rpc("school_student_progress", {
        p_school_id: schoolId === heltz ? topgear : heltz,
      });
      expect(other.error?.code).toBe("42501");
    }
  });
});
