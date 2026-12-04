/**
 * The account pages (owner, 2026-12-04: accounts are required), called as
 * React Router calls them with real cookies: signing in (a wrong password
 * stays on the page; a right one loads `next` with the session's cookies),
 * a password reset asked for (the email kept in a signed cookie, never the
 * URL), /welcome (a name, a username and public or private, once; then
 * on), and `/<username>` (a 404 for what no username could be, sign-in
 * first for a guest, a lock for a private profile, in full for its school).
 * Fresh accounts only.
 */
import { describe, expect, it } from "vitest";

import { action as forgotAction } from "~/routes/auth/forgot-password";
import { action as signInAction } from "~/routes/auth/sign-in";
import { loader as profileLoader } from "~/routes/profile";
import {
  action as welcomeAction,
  loader as welcomeLoader,
} from "~/routes/welcome";

import {
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
} from "../db/helpers";
import {
  getRequest,
  makeAccount,
  postRequest,
  remixFields,
  routeArgs,
  run,
  signedInArgs,
  signInCookies,
} from "./harness";

const signIn = (fields: Record<string, unknown>) =>
  run(() =>
    signInAction(
      routeArgs({
        request: postRequest("/sign-in", remixFields(fields)),
      }) as never,
    ),
  );

const profile = (username: string, cookie?: string) =>
  run(() =>
    profileLoader(
      routeArgs({
        request: getRequest(`/${username}`, cookie),
        params: { username },
      }) as never,
    ),
  );

describe("/sign-in", () => {
  it("keeps a wrong password on the page, with a plain sentence", async () => {
    const me = await makeAccount("acct-wrong");
    const out = await signIn({ email: me.email, password: "nope-1234" });
    expect(out.status).toBe(400);
    expect(out.data.failure).toMatch(/do not match/);
  });

  it("signs in and loads the page asked for, with the session's cookies", async () => {
    const me = await makeAccount("acct-right");
    const out = await signIn({
      email: me.email,
      password: "driverush-local-1",
      next: "/leaderboard?tab=theory",
    });
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toBe("/leaderboard?tab=theory");
    expect(out.headers.get("Set-Cookie")).toMatch(/sb-.*-auth-token/);
  });

  it("never sends anyone to another site", async () => {
    const me = await makeAccount("acct-next");
    const out = await signIn({
      email: me.email,
      password: "driverush-local-1",
      next: "//evil.test/x",
    });
    expect(out.headers.get("Location")).toBe("/home");
  });
});

describe("/forgot-password", () => {
  it("keeps the email in a signed cookie, not the address", async () => {
    const me = await makeAccount("acct-forgot");
    const out = await run(() =>
      forgotAction(
        routeArgs({
          request: postRequest(
            "/forgot-password",
            remixFields({ email: me.email }),
          ),
        }) as never,
      ),
    );
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toBe("/reset-password");
    expect(out.headers.get("Set-Cookie")).toMatch(/dr_pending_email=/);
    expect(out.headers.get("Set-Cookie")).not.toContain(me.email);
  });
});

describe("/welcome", () => {
  it("asks a new account once, then sends it on", async () => {
    const me = await makeAccount("acct-welcome", undefined, {
      onboarded: false,
    });
    const cookie = await signInCookies(me.email);
    const first = await run(() =>
      welcomeLoader(
        routeArgs({
          request: getRequest("/welcome?next=/learn", cookie),
        }) as never,
      ),
    );
    expect(first.status).toBe(200);
    expect(first.data.next).toBe("/learn");

    const username = `new_${crypto.randomUUID().slice(0, 8)}`;
    const done = await run(() =>
      welcomeAction(
        routeArgs({
          request: postRequest(
            "/welcome",
            remixFields({
              fullName: "Akinyi Otieno",
              username,
              isPrivate: false,
              next: "/learn",
            }),
            cookie,
          ),
        }) as never,
      ),
    );
    expect(done.status).toBe(302);
    expect(done.headers.get("Location")).toBe("/learn");

    // Onboarded: the wall lets them through, and /welcome sends them on.
    await expect(
      signedInArgs({ request: getRequest("/learn", cookie) }),
    ).resolves.toBeTruthy();
    const again = await run(() =>
      welcomeLoader(
        routeArgs({ request: getRequest("/welcome", cookie) }) as never,
      ),
    );
    expect(again.status).toBe(302);
  });

  it("sends a guest to sign in", async () => {
    const out = await run(() =>
      welcomeLoader(routeArgs({ request: getRequest("/welcome") }) as never),
    );
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toMatch(/^\/sign-in/);
  });
});

describe("/<username>", () => {
  it("is a plain 404 for what no username could be", async () => {
    expect((await profile("about")).status).toBe(404);
    expect((await profile("no.such")).status).toBe(404);
  });

  it("asks a guest to sign in first", async () => {
    const me = await makeAccount("acct-page");
    const out = await profile(me.username!);
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toBe(
      `/sign-in?next=${encodeURIComponent(`/${me.username}`)}`,
    );
  });

  it("shows a public profile, locks a private one, and its school sees it", async () => {
    const pub = await makeAccount("acct-public");
    const priv = await makeAccount("acct-private");
    await serviceClient()
      .from("profiles")
      .update({ is_private: true })
      .eq("id", priv.id);
    const viewer = await signInCookies(
      (await makeAccount("acct-viewer")).email,
    );

    const open = await profile(pub.username!, viewer);
    expect(open.status).toBe(200);
    expect(open.data.profile).toMatchObject({
      visible: true,
      username: pub.username,
      isMe: false,
    });

    const locked = await profile(priv.username!.toUpperCase(), viewer);
    expect(locked.data.profile).toEqual({
      visible: false,
      username: `${priv.username![0]}****`,
      isPrivate: true,
    });

    const heltz = await schoolIdBySlug("heltz");
    await payThroughSchool(
      priv.id,
      heltz,
      await seededBranchId("heltz", "Nairobi CBD"),
    );
    const owner = await signInCookies("owner@heltz.test");
    const seen = await profile(priv.username!, owner);
    expect(seen.data.profile).toMatchObject({
      visible: true,
      isPrivate: true,
      fullName: expect.any(String),
    });
  });
});
