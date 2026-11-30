/**
 * A school's invites through the routes (owner, 2026-11-30: pay to join): a
 * school's add is an invite whose email leads to the school's checkout, a
 * learner's no stays private (no more emails, the school sees it waiting),
 * paying enrols them, a class added at once, a learner and an admin leaving.
 * Emails are caught by a stub in place of Mailpit; everything else is the
 * local stack.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  action as invitesAction,
  loader as invitesLoader,
} from "~/routes/api/me.school-invites";

import { acceptInvite, payThroughSchool, serviceClient } from "../db/helpers";
import {
  makeAccount,
  newSchool,
  postSchool,
  rawPost,
  type SentEmail,
  stubNetwork,
} from "../security/support";
import {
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
  school = await newSchool("invites");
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
      .select("id, status, user_id, end_reason, sent_count")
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

describe("a school's add is an invite, joined by paying", () => {
  it("emails the school's checkout, and enrols the learner once they pay", async () => {
    const learner = await makeAccount("invites-existing");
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
    expect(mail?.html).toContain(`/pass?invite=${link.id}`);

    const listed = await asLearner(cookie);
    expect(listed.data.invites.map((i: { id: string }) => i.id)).toEqual([
      link.id,
    ]);
    // A yes is not a route of its own any more: joining is paying.
    const joined = await asLearner(cookie, { intent: "join", linkId: link.id });
    expect(joined.data.ok).toBe(false);

    await payThroughSchool(learner.id, school.schoolId, school.branchId);
    expect((await linkOf(learner.email)).status).toBe("active");
    const after = await asLearner(cookie);
    expect(after.data.invites).toEqual([]);
    expect(after.data.enrolments.map((e: { id: string }) => e.id)).toEqual([
      link.id,
    ]);

    const left = await asLearner(cookie, { intent: "leave", linkId: link.id });
    expect(left.data.ok).toBe(true);
    expect(await linkOf(learner.email)).toMatchObject({
      status: "ended",
      end_reason: "left",
    });
  });

  it("keeps a no private: the school sees it waiting, and no more emails go", async () => {
    const learner = await makeAccount("invites-no");
    const cookie = await signInCookies(learner.email);
    await post({
      intent: "add-student",
      email: learner.email,
      branchId: school.branchId,
    });
    const link = await linkOf(learner.email);
    const declined = await asLearner(cookie, {
      intent: "decline",
      linkId: link.id,
    });
    expect(declined.data.ok).toBe(true);
    expect((await linkOf(learner.email)).status).toBe("pending");
    expect((await asLearner(cookie)).data.invites).toEqual([]);

    // Ten minutes later the school sends it again: counted, never delivered.
    await serviceClient()
      .from("school_student_links")
      .update({
        last_sent_at: new Date(Date.now() - 11 * 60_000).toISOString(),
      })
      .eq("id", link.id);
    const before = emails.filter((e) => e.to === learner.email).length;
    const resent = await inline({ intent: "resend-student", linkId: link.id });
    expect(resent.status).toBe(200);
    expect((await linkOf(learner.email)).sent_count).toBe(2);
    await new Promise((r) => setTimeout(r, 200));
    expect(emails.filter((e) => e.to === learner.email)).toHaveLength(before);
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

describe("an admin leaves", () => {
  it("leaves on their own and is sent to /school; an owner cannot", async () => {
    const admin = await makeAccount("months-admin");
    await post({
      intent: "add-admin",
      email: admin.email,
      branchIds: [school.branchId],
    });
    // An invite they accept first (owner, 2026-11-30).
    await acceptInvite(admin.email, school.schoolId);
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
