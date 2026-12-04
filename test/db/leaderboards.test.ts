/**
 * The leaderboards through the real API (owner, 2026-12-03), as real
 * signed-in people and guests: practice earns points, a learner is listed by
 * the name they show and never by an id or an email, hiding takes them off
 * every board, a school's board is its students' and its people's, and the
 * points tables are nobody's to read. Fresh accounts only; the seeded ones
 * are only read.
 */
import { describe, expect, it } from "vitest";

import {
  getLeaderboard,
  getMyLeaderboardRank,
  getMyLeaderboardSchool,
} from "~/database/leaderboards/queries";
import {
  getMyLeaderboardSettings,
  setMyDisplayName,
  setMyLeaderboardVisible,
} from "~/database/profiles/leaderboard-settings";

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

const uniqueName = () =>
  `Racer ${crypto
    .randomUUID()
    .replace(/[0-9-]/g, "")
    .slice(0, 6)}`;

describe("leaderboards", () => {
  it("lists a learner by the name they show, with their points, and nothing else", async () => {
    const me = await makeAccount("board-racer");
    const name = uniqueName();
    expect((await setMyDisplayName(me.client, name)).error).toBeNull();
    const challenges = await tasks();
    await drive(me.client, challenges, 905);

    const rank = await getMyLeaderboardRank(me.client, {
      board: "all",
      period: "week",
    });
    expect(rank.listed).toBe(true);
    expect(rank.points).toBe(challenges.length * 910);
    expect(rank.rank).not.toBeNull();

    const everyone = await getLeaderboard(anonClient(), {
      board: "all",
      period: "week",
      limit: 100,
    });
    const row = everyone.find((r) => r.name === name);
    if (rank.rank! <= 100) {
      expect(row).toEqual({
        rank: rank.rank,
        name,
        school: null,
        points: challenges.length * 910,
        isMe: false,
      });
    }
    // The raw rows carry no id, email or full name.
    const raw = await anonClient().rpc("leaderboard", {
      p_board: "all",
      p_period: "week",
      p_limit: 3,
    });
    expect(raw.error).toBeNull();
    for (const r of raw.data ?? [])
      expect(Object.keys(r).sort()).toEqual([
        "display_name",
        "is_me",
        "points",
        "rank",
        "school_name",
      ]);

    const mine = await getLeaderboard(me.client, {
      board: "all",
      period: "week",
      limit: 100,
    });
    if (rank.rank! <= 100)
      expect(mine.find((r) => r.name === name)?.isMe).toBe(true);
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

  it("hiding takes a learner off the boards; they keep their points", async () => {
    const me = await makeAccount("board-hidden");
    const name = uniqueName();
    await setMyDisplayName(me.client, name);
    await drive(me.client, await tasks(), 1000);
    expect((await setMyLeaderboardVisible(me.client, false)).error).toBeNull();

    const rank = await getMyLeaderboardRank(me.client, {
      board: "all",
      period: "all",
    });
    expect(rank).toMatchObject({ rank: null, listed: false });
    expect(rank.points).toBeGreaterThan(0);
    const all = await getLeaderboard(anonClient(), {
      board: "all",
      period: "all",
      limit: 100,
    });
    expect(all.some((r) => r.name === name)).toBe(false);
    expect((await getMyLeaderboardSettings(me.client)).visible).toBe(false);
  });

  it("refuses a name with an email, with a plain sentence", async () => {
    const me = await makeAccount("board-email");
    const result = await setMyDisplayName(me.client, "me@mail.com");
    expect(result.error).toMatch(/no email, link or phone number/);
    await setMyDisplayName(me.client, "");
    expect((await getMyLeaderboardSettings(me.client)).displayName).toBeNull();
  });

  it("a guest looks at the boards but has no rank, and nobody reads the points tables", async () => {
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

  it("a school's board is its students', read by its people only", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const me = await makeAccount("board-student");
    await payThroughSchool(
      me.id,
      heltz,
      await seededBranchId("heltz", "Nairobi CBD"),
    );
    const name = uniqueName();
    await setMyDisplayName(me.client, name);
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
    expect(mine.find((r) => r.name === name)).toMatchObject({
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
    expect(seen.some((r) => r.name === name)).toBe(true);
    expect(seen.every((r) => r.school === "Heltz Driving Academy")).toBe(true);

    const stranger = await signInWithPassword("esther@learner.test");
    await expect(
      getLeaderboard(stranger, {
        board: "all",
        period: "week",
        schoolId: heltz,
      }),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      getLeaderboard(anonClient(), {
        board: "all",
        period: "week",
        schoolId: heltz,
      }),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
