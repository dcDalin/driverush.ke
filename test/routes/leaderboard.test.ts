/**
 * `/leaderboard` and `/account/settings` (owner, 2026-12-03), their loaders
 * and the settings action, called as React Router calls them with real
 * cookies: a guest looks at the everyone board with no place of their own;
 * a learner gets theirs; "My school" without a school is the everyone
 * board; the name is saved through the form and checked again by the
 * action; the switch hides them. Fresh accounts only.
 */
import { describe, expect, it } from "vitest";

import {
  action as settingsAction,
  loader as settingsLoader,
} from "~/routes/account-settings";
import { loader as rankLoader } from "~/routes/api/me.leaderboard-rank";
import { loader as boardLoader } from "~/routes/leaderboard";

import { serviceClient, signInWithPassword } from "../db/helpers";
import {
  flashOf,
  getRequest,
  makeAccount,
  postRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

const board = (path: string, cookie?: string) =>
  run(() =>
    boardLoader(routeArgs({ request: getRequest(path, cookie) }) as never),
  );
const settings = (cookie?: string) =>
  run(() =>
    settingsLoader(
      routeArgs({ request: getRequest("/account/settings", cookie) }) as never,
    ),
  );
const post = (fields: Record<string, string>, cookie?: string) =>
  run(() =>
    settingsAction(
      routeArgs({
        request: postRequest("/account/settings", fields, cookie),
      }) as never,
    ),
  );

/** One passed drive of the first task, scored 1,000, sent as the phone does. */
async function driveOnce(email: string) {
  const { data: task } = await serviceClient()
    .from("catalog_challenges")
    .select("id")
    .is("retired_at", null)
    .order("id")
    .limit(1)
    .single();
  const client = await signInWithPassword(email);
  const now = Date.now();
  const { error } = await client.rpc("record_learner_events", {
    p_sent_at: new Date(now).toISOString(),
    p_events: [
      {
        id: crypto.randomUUID(),
        kind: "task_attempt",
        at: now - 1000,
        challenge: task!.id,
        payload: {
          context: "level",
          outcome: "passed",
          stars: 3,
          score: 1000,
          ms: 20000,
          clean: true,
          hinted: false,
          faults: [],
        },
      },
    ],
  });
  if (error) throw error;
}

describe("/leaderboard", () => {
  it("shows a guest the everyone board this week, with no place of their own", async () => {
    const out = await board("/leaderboard");
    expect(out.status).toBe(200);
    expect(out.data).toMatchObject({
      tab: "everyone",
      period: "week",
      me: null,
      signedIn: false,
      school: null,
    });
    expect(Array.isArray(out.data.rows)).toBe(true);
    expect(out.headers.get("Cache-Control")).toBe("private, no-store");
    for (const row of out.data.rows)
      expect(Object.keys(row).sort()).toEqual([
        "isMe",
        "name",
        "points",
        "rank",
        "school",
      ]);
  });

  it("keeps the tab and the time in the address", async () => {
    const out = await board("/leaderboard?tab=theory&period=all");
    expect(out.data).toMatchObject({ tab: "theory", period: "all" });
    const junk = await board("/leaderboard?tab=signs&period=forever");
    expect(junk.data).toMatchObject({ tab: "everyone", period: "week" });
  });

  it("gives a learner their place, and the everyone board when they have no school", async () => {
    const me = await makeAccount("lb-place");
    await driveOnce(me.email);
    const cookie = await signInCookies(me.email);
    const out = await board("/leaderboard?tab=school", cookie);
    expect(out.status).toBe(200);
    expect(out.data.tab).toBe("everyone");
    expect(out.data.school).toBeNull();
    expect(out.data.me).toMatchObject({ points: 1000, listed: true });
    expect(out.data.me.rank).toBeGreaterThan(0);
    expect(out.data.hidden).toBe(false);
    expect(out.data.shownName).toBe("Learner");

    const rank = await run(() =>
      rankLoader(
        routeArgs({
          request: getRequest("/api/me/leaderboard-rank", cookie),
        }) as never,
      ),
    );
    expect(rank.data.rank).toBe(out.data.me.rank);
    expect(rank.data.week).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("answers a guest's rank with none", async () => {
    const rank = await run(() =>
      rankLoader(
        routeArgs({ request: getRequest("/api/me/leaderboard-rank") }) as never,
      ),
    );
    expect(rank.status).toBe(200);
    expect(rank.data.rank).toBeNull();
  });
});

describe("/account/settings", () => {
  it("asks a guest to sign in", async () => {
    const out = await settings();
    expect(out.data).toEqual({ signedIn: false });
  });

  it("refuses a guest's change", async () => {
    const out = await post({ intent: "set-visible", visible: "false" });
    expect(out.status).toBe(401);
  });

  it("saves a name, checks it again, and goes back to the default when emptied", async () => {
    const me = await makeAccount("lb-name");
    await serviceClient()
      .from("profiles")
      .update({ full_name: "Wanjiku Kamau" })
      .eq("id", me.id);
    const cookie = await signInCookies(me.email);
    expect((await settings(cookie)).data.settings).toMatchObject({
      displayName: null,
      defaultName: "Wanjiku K.",
      shownName: "Wanjiku K.",
      visible: true,
    });

    const saved = await post(
      remixFields({ intent: "set-name", displayName: "  Wanjiku   the Fast " }),
      cookie,
    );
    expect(saved.status).toBe(200);
    expect(saved.data).toEqual({ ok: true });
    expect(await flashOf(saved.headers)).toMatch(/saved/);
    expect((await settings(cookie)).data.settings.shownName).toBe(
      "Wanjiku the Fast",
    );

    const bad = await post(
      remixFields({ intent: "set-name", displayName: "call 0712 345 678" }),
      cookie,
    );
    expect(bad.status).toBe(400);
    expect(bad.data.errors.displayName.message).toMatch(/phone/);

    const reset = await post(
      remixFields({ intent: "set-name", displayName: "" }),
      cookie,
    );
    expect(reset.status).toBe(200);
    expect((await settings(cookie)).data.settings).toMatchObject({
      displayName: null,
      shownName: "Wanjiku K.",
    });
  });

  it("hides and shows the learner with the switch", async () => {
    const me = await makeAccount("lb-switch");
    const cookie = await signInCookies(me.email);
    const hidden = await post(
      { intent: "set-visible", visible: "false" },
      cookie,
    );
    expect(hidden.data).toEqual({ ok: true });
    expect(await flashOf(hidden.headers)).toMatch(/hidden/);
    expect((await settings(cookie)).data.settings.visible).toBe(false);
    const out = await board("/leaderboard", cookie);
    expect(out.data.hidden).toBe(true);

    await post({ intent: "set-visible", visible: "true" }, cookie);
    expect((await settings(cookie)).data.settings.visible).toBe(true);

    const junk = await post(
      { intent: "set-visible", visible: "maybe" },
      cookie,
    );
    expect(junk.status).toBe(400);
  });
});
