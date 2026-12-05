/**
 * `/leaderboard` and `/account/settings` (owner, 2026-12-03; behind the
 * sign-in wall with usernames and private profiles, 2026-12-04), their
 * loaders and the settings action, called as React Router calls them with
 * real cookies, after the wall's middleware: a guest is sent to sign in; a
 * learner gets their place; "My school" without a school is the everyone
 * board; the profile form saves a name, a username and privacy, checked
 * again by the action; a new password needs the one they have now. Fresh
 * accounts only.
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
  signedInArgs,
  signInCookies,
  streamedOf,
} from "./harness";

const board = (path: string, cookie?: string) =>
  run(async () =>
    boardLoader(
      (await signedInArgs({ request: getRequest(path, cookie) })) as never,
    ),
  );
const settings = (cookie?: string) =>
  run(async () =>
    settingsLoader(
      (await signedInArgs({
        request: getRequest("/account/settings", cookie),
      })) as never,
    ),
  );
const post = (fields: Record<string, string>, cookie?: string) =>
  run(async () =>
    settingsAction(
      (await signedInArgs({
        request: postRequest("/account/settings", fields, cookie),
      })) as never,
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
  it("sends a guest to sign in, and back here after", async () => {
    const out = await board("/leaderboard?tab=theory");
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toBe(
      "/sign-in?next=%2Fleaderboard%3Ftab%3Dtheory",
    );
  });

  it("sends an account not onboarded to /welcome first", async () => {
    const me = await makeAccount("lb-new", undefined, { onboarded: false });
    const out = await board("/leaderboard", await signInCookies(me.email));
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toBe("/welcome?next=%2Fleaderboard");
  });

  it("keeps the tab and the time in the address", async () => {
    const me = await makeAccount("lb-tabs");
    const cookie = await signInCookies(me.email);
    const out = await board("/leaderboard?tab=theory&period=all", cookie);
    expect(out.data).toMatchObject({ tab: "theory", period: "all" });
    const junk = await board("/leaderboard?tab=signs&period=forever", cookie);
    expect(junk.data).toMatchObject({ tab: "everyone", period: "week" });
  });

  it("gives a learner their place by username, and the everyone board when they have no school", async () => {
    const me = await makeAccount("lb-place");
    await driveOnce(me.email);
    const cookie = await signInCookies(me.email);
    const out = await board("/leaderboard?tab=school", cookie);
    expect(out.status).toBe(200);
    expect(out.data.tab).toBe("everyone");
    expect(out.data.school).toBeNull();
    const { me: mine, rows } = await streamedOf(
      (out.data as Extract<Awaited<ReturnType<typeof boardLoader>>, object>)
        .standings,
    );
    expect(mine).toMatchObject({ points: 1000, listed: true });
    expect(mine.rank).toBeGreaterThan(0);
    expect(out.data.username).toBe(me.username);
    expect(out.data.isPrivate).toBe(false);
    for (const row of rows)
      expect(Object.keys(row).sort()).toEqual([
        "fullName",
        "isMe",
        "isPrivate",
        "masked",
        "points",
        "rank",
        "school",
        "username",
      ]);

    const rank = await run(() =>
      rankLoader(
        routeArgs({
          request: getRequest("/api/me/leaderboard-rank", cookie),
        }) as never,
      ),
    );
    expect(rank.data.rank).toBe(mine.rank);
    expect(rank.data.week).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("/account/settings", () => {
  it("sends a guest to sign in", async () => {
    expect((await settings()).status).toBe(302);
    expect((await post(remixFields({ intent: "profile" }))).status).toBe(302);
  });

  it("saves a name, a username and privacy, and checks them again", async () => {
    const me = await makeAccount("lb-profile");
    const cookie = await signInCookies(me.email);
    expect((await settings(cookie)).data.profile).toMatchObject({
      username: me.username,
      isPrivate: false,
    });

    const username = `wanjiku_${crypto.randomUUID().slice(0, 6)}`;
    const saved = await post(
      remixFields({
        intent: "profile",
        fullName: "  Wanjiku   Kamau ",
        username: username.toUpperCase(),
        isPrivate: true,
      }),
      cookie,
    );
    expect(saved.status).toBe(200);
    expect(saved.data).toEqual({ ok: true });
    expect(await flashOf(saved.headers)).toMatch(/saved/);
    expect((await settings(cookie)).data.profile).toMatchObject({
      fullName: "Wanjiku Kamau",
      username,
      isPrivate: true,
    });

    const bad = await post(
      remixFields({
        intent: "profile",
        fullName: "call 0712 345 678",
        username,
        isPrivate: true,
      }),
      cookie,
    );
    expect(bad.status).toBe(400);
    expect(bad.data.errors.fullName.message).toMatch(/phone/);

    const reserved = await post(
      remixFields({
        intent: "profile",
        fullName: "W K",
        username: "theory",
        isPrivate: false,
      }),
      cookie,
    );
    expect(reserved.status).toBe(400);
    expect(reserved.data.errors.username.message).toMatch(/kept for DriveRush/);

    const other = await makeAccount("lb-taken");
    const taken = await post(
      remixFields({
        intent: "profile",
        fullName: "W K",
        username: other.username,
        isPrivate: false,
      }),
      cookie,
    );
    expect(taken.status).toBe(400);
    expect(taken.data.errors.username.message).toMatch(/taken/);
  });

  it("changes the password only with the one they have now", async () => {
    const me = await makeAccount("lb-password");
    const cookie = await signInCookies(me.email);
    const wrong = await post(
      remixFields({
        intent: "password",
        currentPassword: "not-it-1",
        password: "newpass-2026",
      }),
      cookie,
    );
    expect(wrong.status).toBe(400);
    expect(wrong.data.errors.currentPassword.message).toMatch(
      /not your password/,
    );

    const done = await post(
      remixFields({
        intent: "password",
        currentPassword: "driverush-local-1",
        password: "newpass-2026",
      }),
      cookie,
    );
    expect(done.status).toBe(200);
    expect(await flashOf(done.headers)).toMatch(/new password/);
    await expect(
      signInWithPassword(me.email, "newpass-2026"),
    ).resolves.toBeTruthy();
  });
});
