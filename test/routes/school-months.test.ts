/**
 * A school month from start to end, through the routes: a school's add is
 * an invite the learner says yes to, a class added at once, a month renewed
 * in its last week, a learner and an admin leaving, and the nightly
 * reminder (only with CRON_SECRET, once per month). Emails are caught by a
 * stub in place of Mailpit; everything else is the local stack.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { loader as cron } from "~/routes/api/cron.nightly";
import {
  action as invitesAction,
  loader as invitesLoader,
} from "~/routes/api/me.school-invites";

import { serviceClient } from "../db/helpers";
import {
  makeAccount,
  newSchool,
  postSchool,
  rawPost,
  type SentEmail,
  stubNetwork,
} from "../security/support";
import {
  flashOf,
  getRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

let emails: SentEmail[] = [];
let school: Awaited<ReturnType<typeof newSchool>>;

beforeAll(async () => {
  ({ emails } = stubNetwork());
  process.env.CRON_SECRET = "cron-secret-for-the-route-tests";
  school = await newSchool("months");
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const post = (fields: Record<string, unknown>, cookie = school.ownerCookie) =>
  postSchool(
    school.schoolId,
    rawPost(
      `/school/${school.schoolId}`,
      Object.entries(remixFields(fields)),
      cookie,
    ),
  );
const inline = (fields: Record<string, string>, cookie = school.ownerCookie) =>
  postSchool(
    school.schoolId,
    rawPost(`/school/${school.schoolId}`, Object.entries(fields), cookie),
  );
const linkOf = async (email: string) =>
  (
    await serviceClient()
      .from("school_student_links")
      .select("id, status, user_id, ends_at, end_reason, reminded_at")
      .eq("school_id", school.schoolId)
      .eq("email", email)
      .order("added_at", { ascending: false })
      .limit(1)
      .single()
  ).data!;
const asLearner = (cookie: string, fields?: Record<string, string>) =>
  fields
    ? run(() =>
        invitesAction(
          routeArgs({
            request: rawPost(
              "/api/me/school-invites",
              Object.entries(fields),
              cookie,
            ),
          }) as never,
        ),
      )
    : run(() =>
        invitesLoader(
          routeArgs({
            request: getRequest("/api/me/school-invites", cookie),
          }) as never,
        ),
      );

describe("a school's add is an invite", () => {
  it("waits for an existing learner's yes, then starts", async () => {
    const learner = await makeAccount("months-existing");
    const cookie = await signInCookies(learner.email);
    await post({
      intent: "add-student",
      email: learner.email,
      branchId: school.branchId,
    });
    const link = await linkOf(learner.email);
    expect(link.status).toBe("pending");
    expect(link.user_id).toBeNull();
    const mail = emails.find((e) => e.to === learner.email);
    expect(mail?.html).toContain("/account/schools");

    const listed = await asLearner(cookie);
    expect(listed.data.invites.map((i: { id: string }) => i.id)).toEqual([
      link.id,
    ]);
    const joined = await asLearner(cookie, { intent: "join", linkId: link.id });
    expect(joined.data.ok).toBe(true);
    expect((await linkOf(learner.email)).status).toBe("active");
    expect((await asLearner(cookie)).data.current.id).toBe(link.id);

    const left = await asLearner(cookie, { intent: "leave", linkId: link.id });
    expect(left.data.ok).toBe(true);
    expect(await linkOf(learner.email)).toMatchObject({
      status: "ended",
      end_reason: "left",
    });
  });
});

describe("a class at once", () => {
  it("answers each email, and emails the invited ones", async () => {
    const a = `months-a-${crypto.randomUUID().slice(0, 6)}@security.test`;
    const b = `months-b-${crypto.randomUUID().slice(0, 6)}@security.test`;
    const res = await post({
      intent: "add-students",
      branchId: school.branchId,
      emails: `Name,Email\nWanjiru,"${a}"\n${b}; ${a}\nnot-an-email`,
    });
    expect(res.data.ok).toBe(true);
    expect(res.data.rows).toEqual([
      { email: a, outcome: "invited", reason: null },
      { email: b, outcome: "invited", reason: null },
    ]);
    expect(emails.filter((e) => e.to === a || e.to === b)).toHaveLength(2);
  });
});

describe("a month renewed, a month reminded", () => {
  let learnerEmail = "";
  let linkId = "";
  beforeAll(async () => {
    const learner = await makeAccount("months-renew");
    learnerEmail = learner.email;
    await post({
      intent: "add-student",
      email: learner.email,
      branchId: school.branchId,
    });
    linkId = (await linkOf(learner.email)).id;
    await asLearner(await signInCookies(learner.email), {
      intent: "join",
      linkId,
    });
  });

  it("is too early to renew in the first weeks", async () => {
    const res = await inline({ intent: "renew-student", linkId });
    expect(res.status).toBe(400);
    expect(await flashOf(res.headers)).toMatch(/last 7 days|too early/i);
  });

  it("reminds the learner and the school once, with the secret only", async () => {
    await serviceClient()
      .from("school_student_links")
      .update({ ends_at: new Date(Date.now() + 2 * 864e5).toISOString() })
      .eq("id", linkId);
    const call = (auth?: string) =>
      run(() =>
        cron(
          routeArgs({
            request: new Request("http://localhost/api/cron/nightly", {
              headers: auth ? { Authorization: auth } : {},
            }),
          }) as never,
        ),
      );
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    const before = emails.length;
    expect((await call(`Bearer ${process.env.CRON_SECRET}`)).status).toBe(200);
    const sent = emails.slice(before);
    expect(sent.map((e) => e.to)).toContain(learnerEmail);
    expect(sent.map((e) => e.to)).toContain(school.owner.email);
    expect((await linkOf(learnerEmail)).reminded_at).not.toBeNull();
    const again = emails.length;
    await call(`Bearer ${process.env.CRON_SECRET}`);
    expect(
      emails.slice(again).filter((e) => e.to === learnerEmail),
    ).toHaveLength(0);
  });

  it("renews a month in its last week, from its end", async () => {
    const before = Date.parse((await linkOf(learnerEmail)).ends_at!);
    const res = await inline({ intent: "renew-student", linkId });
    expect(res.data.ok).toBe(true);
    const after = await linkOf(learnerEmail);
    expect(Date.parse(after.ends_at!)).toBeGreaterThan(before + 27 * 864e5);
    expect(after.reminded_at).toBeNull();
  });
});

describe("an admin leaves", () => {
  it("leaves on their own and is sent to /school; an owner cannot", async () => {
    const admin = await makeAccount("months-admin");
    await post({
      intent: "add-admin",
      email: admin.email,
      branchIds: [school.branchId],
    });
    const cookie = await signInCookies(admin.email);
    const left = await inline({ intent: "leave-school" }, cookie);
    expect(left.status).toBe(302);
    expect(left.headers.get("location")).toBe("/school");
    const { count } = await serviceClient()
      .from("school_members")
      .select("id", { count: "exact", head: true })
      .eq("school_id", school.schoolId)
      .eq("user_id", admin.id);
    expect(count).toBe(0);
    const owner = await inline({ intent: "leave-school" });
    expect(owner.status).toBe(400);
  });
});
