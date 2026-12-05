/**
 * Learner invites through the routes (owner, 2026-12-03), called as React
 * Router calls them with real cookies: `/i/:code` keeps the code in an
 * httpOnly cookie and goes home; `/api/me/referral` records it for a new
 * account after sign-up and clears the cookies on a final answer; and
 * `/account/invites` gives the learner their link, friends and days
 * (a friend paid: 7 days), never an email. Fresh accounts only.
 */
import { describe, expect, it } from "vitest";

import { loader as invitesLoader } from "~/routes/account-invites";
import { action as claimAction } from "~/routes/api/me.referral";
import { INVITE_LANDING, loader as linkLoader } from "~/routes/invite-link";

import { payOwnPass, serviceClient } from "../db/helpers";
import {
  getRequest,
  makeAccount,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

async function codeOf(id: string) {
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("invite_code")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data.invite_code;
}

const open = (code: string) =>
  run(async () =>
    linkLoader(
      routeArgs({ request: getRequest(`/i/${code}`), params: { code } }),
    ),
  );

const claim = (cookie?: string) =>
  run(() =>
    claimAction(
      routeArgs({
        request: new Request("http://localhost/api/me/referral", {
          method: "POST",
          headers: cookie ? { Cookie: cookie } : {},
        }),
      }),
    ),
  );

/** The page, with its streamed link and friends merged in (as drawn). */
const invites = async (cookie?: string) => {
  const out = await run(() =>
    invitesLoader(
      routeArgs({ request: getRequest("/account/invites", cookie) }),
    ),
  );
  if (!out.data.signedIn) return out;
  const read = await out.data.referrals;
  if (!read.ok) throw read.error;
  const { referrals: _streamed, ...frame } = out.data;
  return { ...out, data: { ...frame, ...read.value } };
};

describe("/i/:code", () => {
  it("keeps a code in an httpOnly cookie and goes home, invited", async () => {
    const out = await open("ab2cd3ef");
    expect(out.status).toBe(302);
    expect(out.headers.get("Location")).toBe(INVITE_LANDING);
    const cookies = out.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toMatch(/^dr_ref=AB2CD3EF; .*Max-Age=2592000.*HttpOnly/);
    expect(cookies[0]).toContain("SameSite=Lax");
    expect(cookies[1]).toMatch(/^dr_ref_pending=1; /);
    expect(cookies[1]).not.toContain("HttpOnly");
    expect(out.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("sends a broken code home with nothing set", async () => {
    for (const code of ["short", "ABCDEFGO", "ABCDEFGH1"]) {
      const out = await open(code);
      expect(out.status).toBe(302);
      expect(out.headers.get("Location")).toBe("/");
      expect(out.headers.getSetCookie()).toEqual([]);
    }
  });
});

describe("/api/me/referral", () => {
  it("asks a guest to sign in", async () => {
    expect((await claim("dr_ref=ABCDEFGH")).status).toBe(401);
  });

  it("records the friend after sign-up and clears both cookies", async () => {
    const inviter = await makeAccount("inv-inviter");
    const friend = await makeAccount("inv-friend");
    const code = await codeOf(inviter.id);
    const session = await signInCookies(friend.email);
    const out = await claim(`${session}; dr_ref=${code}; dr_ref_pending=1`);
    expect(out.status).toBe(200);
    expect(out.data).toMatchObject({ status: "claimed" });
    const cleared = out.headers
      .getSetCookie()
      .filter((c) => /^dr_ref(_pending)?=;/.test(c));
    expect(cleared).toHaveLength(2);
    for (const cookie of cleared) expect(cookie).toContain("Max-Age=0");

    const { data } = await serviceClient()
      .from("profiles")
      .select("referred_by")
      .eq("id", friend.id)
      .single();
    expect(data?.referred_by).toBe(inviter.id);
  });

  it("clears the cookies on a refusal: their own link", async () => {
    const me = await makeAccount("inv-self");
    const session = await signInCookies(me.email);
    const out = await claim(
      `${session}; dr_ref=${await codeOf(me.id)}; dr_ref_pending=1`,
    );
    expect(out.data).toMatchObject({
      status: "refused",
      reason: "invite_self",
    });
    expect(
      out.headers.getSetCookie().filter((c) => c.includes("Max-Age=0")),
    ).toHaveLength(2);
  });

  it("answers none, and clears the marker, with no code", async () => {
    const me = await makeAccount("inv-none");
    const out = await claim(
      `${await signInCookies(me.email)}; dr_ref_pending=1`,
    );
    expect(out.data).toEqual({ status: "none" });
    expect(
      out.headers.getSetCookie().some((c) => c.startsWith("dr_ref_pending=;")),
    ).toBe(true);
  });
});

describe("/account/invites", () => {
  it("asks a guest to sign in", async () => {
    const out = await invites();
    expect(out.data).toEqual({ signedIn: false });
  });

  it("gives the learner their link, friends and days, never an email", async () => {
    const inviter = await makeAccount("inv-page");
    const friend = await makeAccount("inv-page-friend");
    const code = await codeOf(inviter.id);
    await claim(
      `${await signInCookies(friend.email)}; dr_ref=${code}; dr_ref_pending=1`,
    );
    await payOwnPass(friend.id);

    const out = await invites(await signInCookies(inviter.email));
    expect(out.status).toBe(200);
    expect(out.headers.get("Cache-Control")).toBe("private, no-store");
    expect(out.data).toMatchObject({
      signedIn: true,
      code,
      // The configured site (APP_ORIGIN), never the request's host.
      link: `${process.env.APP_ORIGIN}/i/${code}`,
      joined: 1,
      paid: 1,
      daysEarned: 7,
    });
    expect(out.data.friends).toHaveLength(1);
    expect(Object.keys(out.data.friends[0]).sort()).toEqual([
      "joinedAt",
      "name",
      "paidAt",
    ]);
    expect(JSON.stringify(out.data)).not.toContain("@");
  });
});
