/**
 * `/account/notifications/stop?t=…` (owner, 2026-11-30): the signed "Stop
 * these emails" link. Opening it changes nothing; the tap (or a mail app's
 * one-click POST) turns that kind's email off for that person, everywhere.
 * A changed, foreign or unknown-kind link does nothing. Needs the local
 * stack with the fixture (`npm run db:reset`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { emailTokenSecret } from "~/lib/notifications/stop-token.server";
import { action, loader } from "~/routes/account-notification-stop";
import { signStopToken } from "~shared/email-token.ts";

import { serviceClient } from "../db/helpers";
import { getRequest, makeAccount, routeArgs, run } from "./harness";

const KIND = "learner_joined";
let user = "";
let good = "";

beforeAll(async () => {
  const account = await makeAccount("stop-email");
  user = account.id;
  const secret = emailTokenSecret();
  expect(secret).not.toBeNull();
  good = await signStopToken({ user, kind: KIND }, secret!);
});

afterAll(async () => {
  await serviceClient()
    .from("notification_preferences")
    .delete()
    .eq("user_id", user);
});

async function emailSwitch(): Promise<boolean | null> {
  const { data } = await serviceClient()
    .from("notification_preferences")
    .select("email")
    .eq("user_id", user)
    .eq("kind", KIND)
    .is("school_id", null)
    .maybeSingle();
  return data?.email ?? null;
}

const open = (token: string) =>
  run(() =>
    loader(
      routeArgs({
        request: getRequest(
          `/account/notifications/stop?t=${encodeURIComponent(token)}`,
        ),
      }),
    ),
  );

const post = (path: string, body: FormData | URLSearchParams) =>
  run(() =>
    action(
      routeArgs({
        request: new Request(`http://localhost${path}`, {
          method: "POST",
          body,
        }),
      }),
    ),
  );

describe("stop these emails", () => {
  it("opening the link names the kind and changes nothing", async () => {
    const res = await open(good);
    expect(res.data).toEqual({ valid: true, label: expect.any(String) });
    expect(await emailSwitch()).toBeNull();
  });

  it("refuses a changed, foreign or empty link, and changes nothing", async () => {
    const foreign = await signStopToken(
      { user, kind: KIND },
      "someone-elses-secret-that-is-long-enough",
    );
    const unknownKind = await signStopToken(
      { user, kind: "no_such_kind" },
      emailTokenSecret()!,
    );
    for (const token of [`${good}x`, foreign, unknownKind, ""]) {
      expect((await open(token)).data).toEqual({ valid: false, label: null });
      const form = new FormData();
      form.set("t", token);
      expect((await post("/account/notifications/stop", form)).status).toBe(
        400,
      );
    }
    expect(await emailSwitch()).toBeNull();
  });

  it("the tap turns that kind's email off", async () => {
    const form = new FormData();
    form.set("t", good);
    const res = await post("/account/notifications/stop", form);
    expect(res.data).toEqual({ ok: true });
    expect(await emailSwitch()).toBe(false);
  });

  it("a mail app's one-click POST works with the token in the address", async () => {
    await serviceClient()
      .from("notification_preferences")
      .delete()
      .eq("user_id", user);
    const res = await post(
      `/account/notifications/stop?t=${encodeURIComponent(good)}`,
      new URLSearchParams({ "List-Unsubscribe": "One-Click" }),
    );
    expect(res.data).toEqual({ ok: true });
    expect(await emailSwitch()).toBe(false);
  });
});
