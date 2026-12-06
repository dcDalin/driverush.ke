/**
 * /pass for a learner a school invited (owner, 2026-11-30: pay to join):
 * which invites it offers, what it says about the passes already running,
 * whose invite a checkout may use, rejoining free while a school's pass
 * still runs, and paying by code after a release (same track, enrolled
 * again). Paystack and Mailpit are stubbed; fresh accounts only, invited by
 * the seeded Heltz.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { action as passAction, loader as passLoader } from "~/routes/pass";
import { loader as doneLoader } from "~/routes/pass-done";

import {
  endTrackPasses,
  payOwnPass,
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  tracksOf,
} from "../db/helpers";
import {
  makeAccount,
  newSchool,
  postSchool,
  rawPost,
  stubNetwork,
} from "../security/support";
import { withSchools } from "../support/pass-page";
import {
  doneOf,
  flashOf,
  getRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

let net: ReturnType<typeof stubNetwork>;
let heltz = "";
let cbd = "";
let owner = "";

beforeAll(async () => {
  net = stubNetwork();
  heltz = await schoolIdBySlug("heltz");
  cbd = await seededBranchId("heltz", "Nairobi CBD");
  owner = await signInCookies("owner@heltz.test");
});

afterAll(() => {
  vi.unstubAllGlobals();
});

/** Heltz's owner invites the email; the new link's id. */
async function heltzInvites(email: string) {
  const out = await postSchool(
    heltz,
    rawPost(
      `/school/${heltz}`,
      Object.entries(
        remixFields({ intent: "add-student", email, branchId: cbd }),
      ),
      owner,
    ),
  );
  expect(out.data?.ok, "Heltz's add-student").toBe(true);
  return (await openLink(heltz, email)).id;
}

async function openLink(schoolId: string, email: string) {
  const { data } = await serviceClient()
    .from("school_student_links")
    .select("id, status")
    .eq("school_id", schoolId)
    .eq("email", email)
    .order("added_at", { ascending: false })
    .limit(1)
    .single();
  return data!;
}

async function linksOf(schoolId: string, userId: string) {
  const { data } = await serviceClient()
    .from("school_student_links")
    .select("id, status")
    .eq("school_id", schoolId)
    .eq("user_id", userId);
  return data ?? [];
}

async function release(linkId: string) {
  const out = await postSchool(
    heltz,
    rawPost(
      `/school/${heltz}`,
      [
        ["intent", "release-student"],
        ["linkId", linkId],
      ],
      owner,
    ),
  );
  expect(out.data?.ok, "Heltz's release-student").toBe(true);
}

const loadPass = async (cookie: string, query = "") =>
  withSchools(
    (
      await run(() =>
        passLoader(
          routeArgs({ request: getRequest(`/pass${query}`, cookie) }) as never,
        ),
      )
    ).data,
  );

const postPass = (cookie: string, entries: [string, string][]) =>
  run(() =>
    passAction(
      routeArgs({ request: rawPost("/pass", entries, cookie) }) as never,
    ),
  );

const buy = (cookie: string, fields: Record<string, unknown>) =>
  postPass(
    cookie,
    Object.entries(remixFields({ intent: "buy", level: "", ...fields })),
  );

async function learner(label: string) {
  const account = await makeAccount(label);
  return { ...account, cookie: await signInCookies(account.email) };
}

describe("/pass?invite=", () => {
  it("features the learner's own open invite", async () => {
    const me = await learner("pi-open");
    const linkId = await heltzInvites(me.email);
    const page = await loadPass(me.cookie, `?invite=${linkId}`);
    expect(page.invite).toBe(linkId);
    expect(page.inviteMissing).toBe(false);
    expect(page.offers).toEqual([
      expect.objectContaining({
        link_id: linkId,
        code: "HELTZ",
        linked: false,
      }),
    ]);
  });

  it("says the invite is missing once it has lapsed", async () => {
    const me = await learner("pi-lapsed");
    const linkId = await heltzInvites(me.email);
    await serviceClient()
      .from("school_student_links")
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", linkId);
    const page = await loadPass(me.cookie, `?invite=${linkId}`);
    expect(page.inviteMissing).toBe(true);
    expect(page.offers).toEqual([]);
  });

  it("says the invite is missing when it is someone else's", async () => {
    const invited = await learner("pi-invited");
    const linkId = await heltzInvites(invited.email);
    const other = await learner("pi-other");
    const page = await loadPass(other.cookie, `?invite=${linkId}`);
    expect(page.inviteMissing).toBe(true);
    expect(page.offers).toEqual([]);
  });

  it("says the invite is missing from a school that is not public and has no bank", async () => {
    const school = await newSchool("pinvite");
    const me = await learner("pi-halfmade");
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
    const linkId = (await openLink(school.schoolId, me.email)).id;
    const page = await loadPass(me.cookie, `?invite=${linkId}`);
    expect(page.inviteMissing).toBe(true);
    expect(page.offers).toEqual([]);
  });
});

describe("/pass and the passes already running", () => {
  it("lists running passes and dates the own pass only while it runs (renew once it ends)", async () => {
    const me = await learner("pi-running");
    await payThroughSchool(me.id, heltz, cbd);

    let page = await loadPass(me.cookie);
    expect(page.running).toEqual([
      expect.objectContaining({ name: "Heltz Driving Academy" }),
    ]);
    // Only a school pass so far: their own pass can be bought now.
    expect(page.ownEndsAt).toBeNull();
    expect(page.own.map((p: { code: string }) => p.code)).toEqual([
      "learner_pass",
      "learner_pass_3m",
    ]);

    await payOwnPass(me.id);
    page = await loadPass(me.cookie);
    expect(page.running).toHaveLength(2);
    expect(page.running).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: null }),
        expect.objectContaining({ name: "Heltz Driving Academy" }),
      ]),
    );
    // Their own pass runs: the page says when they can renew.
    expect(Date.parse(page.ownEndsAt)).toBeGreaterThan(Date.now());

    const own = (await tracksOf(me.id)).find((t) => t.school_id === null)!;
    await endTrackPasses(own.id);
    page = await loadPass(me.cookie);
    expect(page.ownEndsAt).toBeNull();
    expect(page.running).toEqual([
      expect.objectContaining({ name: "Heltz Driving Academy" }),
    ]);
  });
});

describe("paying through an invite", () => {
  it("refuses a school pass on another learner's invite, with a toast", async () => {
    const invited = await learner("pi-victim");
    const linkId = await heltzInvites(invited.email);
    const thief = await learner("pi-thief");
    const out = await buy(thief.cookie, { plan: "school_pass", linkId });
    expect(out.status).not.toBe(302);
    expect(out.data.ok).toBe(false);
    expect(await flashOf(out.headers)).toMatch(/invite is no longer open/);
    const { count } = await serviceClient()
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("payer_user_id", thief.id);
    expect(count).toBe(0);
  });

  it("sends the learner's own invite to Paystack with Heltz's subaccount and DriveRush's share", async () => {
    const me = await learner("pi-pays");
    const linkId = await heltzInvites(me.email);
    const out = await buy(me.cookie, { plan: "school_pass", linkId });
    expect(out.status).toBe(302);
    const reference = (out.headers.get("location") ?? "").replace(
      "https://checkout.paystack.com/",
      "",
    );
    expect(reference).toMatch(/^dr_/);
    expect(net.initialized.at(-1)).toMatchObject({
      reference,
      amount: 70000,
      subaccount: "ACCT_local_heltz",
      // Heltz's deal: 25% of its KES 700.
      transaction_charge: 17500,
      bearer: "subaccount",
      email: me.email,
    });
  });
});

describe("rejoining a school", () => {
  it("rejoins free while the school's pass still runs after a release", async () => {
    const me = await learner("pi-rejoin");
    await payThroughSchool(me.id, heltz, cbd);
    const enrolled = await openLink(heltz, me.email);
    expect(enrolled.status).toBe("active");
    await release(enrolled.id);
    const again = await heltzInvites(me.email);
    expect(again).not.toBe(enrolled.id);

    const out = await postPass(me.cookie, [
      ["intent", "rejoin"],
      ["linkId", again],
    ]);
    expect(out.data.ok).toBe(true);
    expect(await flashOf(out.headers)).toBe("You are back with your school.");
    expect((await openLink(heltz, me.email)).status).toBe("active");
    const { count } = await serviceClient()
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("payer_user_id", me.id);
    expect(count, "no second payment").toBe(1);
  });

  it("refuses to rejoin, with a toast, when the school's pass is not running", async () => {
    const me = await learner("pi-norejoin");
    await payThroughSchool(me.id, heltz, cbd);
    const enrolled = await openLink(heltz, me.email);
    await release(enrolled.id);
    const heltzTrack = (await tracksOf(me.id)).find(
      (t) => t.school_id === heltz,
    )!;
    await endTrackPasses(heltzTrack.id);
    const again = await heltzInvites(me.email);

    const out = await postPass(me.cookie, [
      ["intent", "rejoin"],
      ["linkId", again],
    ]);
    expect(out.data.ok).toBe(false);
    expect(await flashOf(out.headers)).not.toBe("");
    expect((await openLink(heltz, me.email)).status).toBe("pending");
  });

  it("refuses to rejoin a school the learner never paid", async () => {
    const me = await learner("pi-neverpaid");
    const linkId = await heltzInvites(me.email);
    const out = await postPass(me.cookie, [
      ["intent", "rejoin"],
      ["linkId", linkId],
    ]);
    expect(out.data.ok).toBe(false);
    expect((await openLink(heltz, me.email)).status).toBe("pending");
  });
});

describe("paying by code after a release", () => {
  it("enrols the learner again on the same track, not a second one", async () => {
    const me = await learner("pi-bycode");
    await payThroughSchool(me.id, heltz, cbd);
    const first = await openLink(heltz, me.email);
    await release(first.id);
    // One pass at a time (owner, 2026-12-06): back once that pass ended.
    const ran = (await tracksOf(me.id)).find((t) => t.school_id === heltz)!;
    await endTrackPasses(ran.id);
    const before = await tracksOf(me.id);
    const heltzTrack = before.find((t) => t.school_id === heltz)!;

    const out = await buy(me.cookie, {
      plan: "school_pass",
      schoolCode: "HELTZ",
      branchId: cbd,
    });
    expect(out.status).toBe(302);
    const reference = (out.headers.get("location") ?? "").replace(
      "https://checkout.paystack.com/",
      "",
    );
    // Released, then back by the code: a self-joined learner pays the
    // self-enrolment fee (owner, 2026-12-05).
    net.verdicts.set(reference, { status: "success", amount: 90000 });
    const done = await run(() =>
      doneLoader(
        routeArgs({
          request: getRequest(`/pass/done?reference=${reference}`, me.cookie),
        }) as never,
      ),
    );
    expect((await doneOf(done.data)).state).toBe("paid");

    expect(await tracksOf(me.id)).toEqual(before);
    const links = await linksOf(heltz, me.id);
    expect(links.filter((l) => l.status === "active")).toHaveLength(1);
    const { data: subs } = await serviceClient()
      .from("learner_subscriptions")
      .select("track_id")
      .eq("user_id", me.id);
    expect(subs?.map((s) => s.track_id)).toEqual([
      heltzTrack.id,
      heltzTrack.id,
    ]);
  });
});
