/**
 * `/account/notifications/unsubscribe?t=…` (owner, 2026-12-21): the
 * "Unsubscribe from all emails" button under every email. Opening it
 * changes nothing; the tap (or a mail app's one-click POST) unsubscribes
 * the address the link names, and "Turn emails back on" undoes it. A
 * stop-these-emails token, a changed or a foreign link does nothing. Needs
 * the local stack (`npm run db:reset`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { emailTokenSecret } from "~/lib/notifications/stop-token.server";
import { action, loader } from "~/routes/account-email-unsubscribe";
import { signStopToken, signUnsubscribeToken } from "~shared/email-token.ts";

import { serviceClient } from "../db/helpers";
import { getRequest, makeAccount, routeArgs, run } from "./harness";

let user = "";
let email = "";
let good = "";

beforeAll(async () => {
  const account = await makeAccount("unsubscribe-all");
  user = account.id;
  email = account.email.toLowerCase();
  good = await signUnsubscribeToken({ user }, emailTokenSecret());
});

afterAll(async () => {
  await serviceClient().from("email_unsubscribes").delete().eq("email", email);
});

async function unsubscribed(): Promise<boolean> {
  const { data } = await serviceClient()
    .from("email_unsubscribes")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  return data !== null;
}

const open = (token: string) =>
  run(() =>
    loader(
      routeArgs({
        request: getRequest(
          `/account/notifications/unsubscribe?t=${encodeURIComponent(token)}`,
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

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe("unsubscribe from all emails", () => {
  it("opening the link changes nothing", async () => {
    expect((await open(good)).data).toEqual({ valid: true, off: false });
    expect(await unsubscribed()).toBe(false);
  });

  it("refuses a changed, foreign or stop-these-emails link", async () => {
    const foreign = await signUnsubscribeToken(
      { user },
      "someone-elses-secret-that-is-long-enough",
    );
    const stopToken = await signStopToken(
      { user, kind: "learner_joined" },
      emailTokenSecret(),
    );
    for (const token of [`${good}x`, foreign, stopToken, ""]) {
      expect((await open(token)).data).toEqual({ valid: false, off: false });
      const res = await post(
        "/account/notifications/unsubscribe",
        form({ t: token }),
      );
      expect(res.status).toBe(400);
    }
    expect(await unsubscribed()).toBe(false);
  });

  it("the tap unsubscribes the address, and turning back on undoes it", async () => {
    const off = await post(
      "/account/notifications/unsubscribe",
      form({ t: good, intent: "off" }),
    );
    expect(off.data).toEqual({ ok: true, off: true });
    expect(await unsubscribed()).toBe(true);
    expect((await open(good)).data).toEqual({ valid: true, off: true });

    const on = await post(
      "/account/notifications/unsubscribe",
      form({ t: good, intent: "on" }),
    );
    expect(on.data).toEqual({ ok: true, off: false });
    expect(await unsubscribed()).toBe(false);
  });

  it("a mail app's one-click POST works with the token in the address", async () => {
    const res = await post(
      `/account/notifications/unsubscribe?t=${encodeURIComponent(good)}`,
      new URLSearchParams({ "List-Unsubscribe": "One-Click" }),
    );
    expect(res.data).toEqual({ ok: true, off: true });
    const { data } = await serviceClient()
      .from("email_unsubscribes")
      .select("source")
      .eq("email", email)
      .single();
    expect(data?.source).toBe("mail_app");
  });
});
