/**
 * The leaderboards through the real API (owner, 2026-12-03; usernames and
 * private profiles 2026-12-04), as real signed-in people: practice earns
 * points, a learner is listed by their username and never by an id or an
 * email, a private one is masked to other learners but not to their school,
 * a school's board is its students' and its people's, guests see nothing,
 * and the points tables are nobody's to read. Fresh accounts only; the
 * seeded ones are only read.
 */
import { describe, expect, it } from "vitest";

import {
  getLeaderboard,
  getMyLeaderboardRank,
  getMyLeaderboardSchool,
} from "~/database/leaderboards/queries";
import { updateMyProfile } from "~/database/profiles/profile";

import {
  anonClient,
  type Client,
  makeAccount,
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
} from "./helpers";

/** Ten driving tasks of the course, from the catalog. */
async function tasks(n = 10): Promise<string[]> {
  const { data, error } = await serviceClient()
    .from("catalog_challenges")
    .select("id")
    .is("retired_at", null)
    .order("id")
    .limit(n);
  if (error) throw error;
  return data.map((c) => c.id);
}

/** Drives each task once, passed with this score, now. */
async function drive(client: Client, challenges: string[], score: number) {
  const now = Date.now();
  const { data, error } = await client.rpc("record_learner_events", {
    p_sent_at: new Date(now).toISOString(),
    p_events: challenges.map((challenge, i) => ({
      id: crypto.randomUUID(),
      kind: "task_attempt",
      at: now - (challenges.length - i) * 1000,
      challenge,
      payload: {
        context: "level",
        outcome: "passed",
        stars: 3,
        score,
        ms: 30000,
        clean: true,
        hinted: false,
        faults: [],
      },
    })),
  });
  if (error) throw error;
  const rejected = (data as { rejected: unknown[] }).rejected;
  expect(rejected).toEqual([]);
}

describe("leaderboards", () => {
  it("lists a learner by their username, with their points, and nothing else", async () => {
    const me = await makeAccount("board-racer");
    const challenges = await tasks();
    await drive(me.client, challenges, 905);

    const rank = await getMyLeaderboardRank(me.client, {
      board: "all",
      period: "week",
    });
    expect(rank.listed).toBe(true);
    expect(rank.points).toBe(challenges.length * 910);
    expect(rank.rank).not.toBeNull();

    const other = await makeAccount("board-viewer");
    const everyone = await getLeaderboard(other.client, {
      board: "all",
      period: "week",
      limit: 100,
    });
    const row = everyone.find((r) => r.username === me.username);
    if (rank.rank! <= 100) {
      expect(row).toEqual({
        rank: rank.rank,
        username: me.username,
        masked: false,
        isPrivate: false,
        fullName: null,
        school: null,
        points: challenges.length * 910,
        isMe: false,
      });
    }
    // The raw rows carry no id or email, and a learner no full name.
    const raw = await other.client.rpc("leaderboard", {
      p_board: "all",
      p_period: "week",
      p_limit: 3,
    });
    expect(raw.error).toBeNull();
    for (const r of raw.data ?? []) {
      expect(Object.keys(r).sort()).toEqual([
        "full_name",
        "is_me",
        "is_private",
        "masked",
        "points",
        "rank",
        "school_name",
        "username",
      ]);
      expect(r.full_name).toBeNull();
    }

    const mine = await getLeaderboard(me.client, {
      board: "all",
      period: "week",
      limit: 100,
    });
    if (rank.rank! <= 100)
      expect(mine.find((r) => r.username === me.username)?.isMe).toBe(true);
  });

  it("a better drive adds only the difference; a worse one nothing", async () => {
    const me = await makeAccount("board-better");
    const [task] = await tasks(1);
    await drive(me.client, [task!], 700);
    await drive(me.client, [task!], 900);
    await drive(me.client, [task!], 500);
    const week = await getMyLeaderboardRank(me.client, {
      board: "board",
      period: "week",
    });
    expect(week.points).toBe(900);
  });

  it("a private learner stays listed, masked to others, in full to themselves", async () => {
    const me = await makeAccount("board-private");
    await drive(me.client, await tasks(), 1000);
    expect(
      (await updateMyProfile(me.client, { isPrivate: true })).error,
    ).toBeNull();

    const rank = await getMyLeaderboardRank(me.client, {
      board: "all",
      period: "all",
    });
    expect(rank.listed).toBe(true);
    const mine = await getLeaderboard(me.client, {
      board: "all",
      period: "all",
      limit: 100,
    });
    if (rank.rank! <= 100)
      expect(mine.find((r) => r.isMe)).toMatchObject({
        username: me.username,
        masked: false,
        isPrivate: true,
      });

    const other = await makeAccount("board-peek");
    const theirs = await getLeaderboard(other.client, {
      board: "all",
      period: "all",
      limit: 100,
    });
    expect(theirs.some((r) => r.username === me.username)).toBe(false);
    if (rank.rank! <= 100)
      expect(
        theirs.find((r) => r.rank === rank.rank && r.masked),
      ).toMatchObject({
        username: `${me.username![0]}****`,
        isPrivate: true,
      });
  });

  it("a guest sees no board and has no rank, and nobody reads the points tables", async () => {
    await expect(
      getLeaderboard(anonClient(), { board: "all", period: "week" }),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      getMyLeaderboardRank(anonClient(), { board: "all", period: "week" }),
    ).rejects.toMatchObject({ code: "42501" });
    const me = await makeAccount("board-tables");
    for (const table of [
      "learner_points",
      "learner_points_week",
      "learner_point_items",
    ] as const) {
      const read = await me.client.from(table).select("*");
      expect(read.error?.code).toBe("42501");
      const guest = await anonClient().from(table).select("*");
      expect(guest.error?.code).toBe("42501");
    }
  });

  it("a school's board is its students', read by its people, who see every name", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const me = await makeAccount("board-student");
    await payThroughSchool(
      me.id,
      heltz,
      await seededBranchId("heltz", "Nairobi CBD"),
    );
    await updateMyProfile(me.client, { isPrivate: true });
    await drive(me.client, await tasks(3), 800);

    expect(await getMyLeaderboardSchool(me.client)).toEqual({
      id: heltz,
      name: "Heltz Driving Academy",
    });
    const mine = await getLeaderboard(me.client, {
      board: "all",
      period: "week",
      schoolId: heltz,
      limit: 100,
    });
    expect(mine.find((r) => r.username === me.username)).toMatchObject({
      school: "Heltz Driving Academy",
      isMe: true,
    });

    const owner = await signInWithPassword("owner@heltz.test");
    const seen = await getLeaderboard(owner, {
      board: "all",
      period: "week",
      schoolId: heltz,
      limit: 100,
    });
    // Private, but their school sees who they are.
    expect(seen.find((r) => r.username === me.username)).toMatchObject({
      masked: false,
      isPrivate: true,
    });
    expect(seen.find((r) => r.username === me.username)?.fullName).toBeTruthy();
    expect(seen.every((r) => r.school === "Heltz Driving Academy")).toBe(true);

    const stranger = await signInWithPassword("esther@learner.test");
    await expect(
      getLeaderboard(stranger, {
        board: "all",
        period: "week",
        schoolId: heltz,
      }),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
