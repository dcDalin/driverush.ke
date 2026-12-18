/**
 * A school end to end through the routes (owner, 2026-11-26), on a fresh
 * school and fresh accounts so the seeded demo stays as it is:
 *
 *   staff create it in set-up and hand it over (the owner is emailed the
 *   invite and the school's deal with DriveRush),
 *   the owner adds a branch and an admin (emailed), the admin adds a student
 *   (emailed) and may not send the bank, the owner sends the bank (Paystack
 *   makes a subaccount; it waits), staff approve it (the owner is emailed),
 *   the school takes payments, the owner sets a price above the old ceiling
 *   but not below the minimum, and changing the owner can keep the old one
 *   on as an admin.
 *
 * Paystack and the email API are stubs; Supabase is the real local stack.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  action as schoolAction,
  loader as schoolLoader,
} from "~/routes/console/school";
import { action as consoleAction } from "~/routes/console/schools";
import {
  action as dashboardAction,
  loader as dashboardLoader,
} from "~/routes/layouts/school-layout";

import { acceptInvite, serviceClient } from "../db/helpers";
import { answerAsPaymentsFunction } from "../support/payments-function";
import { queuedEmails } from "../support/queued-emails";
import { TEST_PAYSTACK } from "../support/test-env";
import {
  consoleArgs,
  flashOf,
  getRequest,
  makeAccount,
  postRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

const realFetch = globalThis.fetch;
const switchedOff: string[] = [];
/** Splits set on Paystack: "<code> <percent>". */
const splitsSet: string[] = [];
const subaccountsSent: Array<Record<string, string>> = [];
/** What the stand-in Paystack holds, by code. */
const held = new Map<string, Record<string, unknown>>();
let made = 0;
/** Codes unique to this run: the database keeps every subaccount's code. */
const RUN = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
const codeOf = (n: number) => `ACCT_journey${RUN}_${n}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const fn = answerAsPaymentsFunction(url, init);
      if (fn) return fn;
      if (!url.startsWith(TEST_PAYSTACK)) {
        return realFetch(input, init);
      }
      if (url.includes("/bank?")) {
        return json({
          status: true,
          message: "Banks",
          data: [
            { name: "Equity Bank", code: "68", type: "kepss", active: true },
          ],
        });
      }
      if (url.endsWith("/subaccount") && init?.method === "POST") {
        made += 1;
        const body = JSON.parse(String(init.body)) as Record<string, string>;
        subaccountsSent.push(body);
        const state = {
          ...body,
          subaccount_code: codeOf(made),
          settlement_bank: "Equity Bank",
          active: true,
          is_verified: false,
        };
        held.set(state.subaccount_code, state);
        return json({
          status: true,
          message: "Subaccount created",
          data: state,
        });
      }
      if (url.includes("/subaccount/") && init?.method === "PUT") {
        const code = decodeURIComponent(url.split("/subaccount/")[1]!);
        const body = JSON.parse(String(init.body)) as {
          active?: boolean;
          percentage_charge?: number;
        };
        if (body.active === false) switchedOff.push(code);
        if (body.percentage_charge !== undefined && body.active !== false) {
          splitsSet.push(`${code} ${body.percentage_charge}`);
        }
        const state = { ...held.get(code), ...body, subaccount_code: code };
        held.set(code, state);
        return json({ status: true, message: "Updated", data: state });
      }
      if (url.includes("/subaccount/") && (init?.method ?? "GET") === "GET") {
        const code = decodeURIComponent(url.split("/subaccount/")[1]!);
        const state = held.get(code);
        return state
          ? json({ status: true, message: "Subaccount retrieved", data: state })
          : json({ status: false, message: "Subaccount not found" }, 404);
      }
      return json({ status: false, message: "Not stubbed" }, 404);
    },
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

// The emails the database queued to one address (Supabase sends them).
const sent = (to: string) => queuedEmails(to);

describe("a school end to end", () => {
  const slug = `journey-${crypto.randomUUID().slice(0, 6)}`;
  let schoolId = "";
  let owner = { email: "", id: "" };
  let staffCookie = "";
  let ownerCookie = "";

  const asSchool = (cookie: string, fields: Record<string, unknown>) =>
    run(() =>
      dashboardAction(
        routeArgs({
          request: postRequest(
            `/school/${schoolId}`,
            remixFields(fields),
            cookie,
          ),
          params: { schoolId },
        }),
      ),
    );
  const loadSchool = (cookie: string) =>
    run(() =>
      dashboardLoader(
        routeArgs({
          request: getRequest(`/school/${schoolId}`, cookie),
          params: { schoolId },
        }),
      ),
    );
  const asStaff = (fields: Record<string, unknown>) =>
    run(() =>
      schoolAction(
        routeArgs({
          request: postRequest(
            `/console/schools/${schoolId}`,
            remixFields(fields),
            staffCookie,
          ),
          params: { schoolId },
        }),
      ),
    );
  const loadStaff = () =>
    run(async () =>
      schoolLoader(
        await consoleArgs({
          request: getRequest(`/console/schools/${schoolId}`, staffCookie),
          params: { schoolId },
        }),
      ),
    );

  it("staff set a school up, then hand it over; the owner is emailed", async () => {
    staffCookie = await signInCookies("admin@driverush.test");
    owner = await makeAccount("journey-owner");
    ownerCookie = await signInCookies(owner.email);
    const created = await run(() =>
      consoleAction(
        routeArgs({
          request: postRequest(
            "/console",
            remixFields({
              intent: "create-school",
              name: "Journey Driving School",
              slug,
              ownerEmail: "",
            }),
            staffCookie,
          ),
          params: {},
        }),
      ),
    );
    schoolId = created.headers.get("location")!.split("/").pop()!;
    const handed = await asStaff({
      intent: "hand-over",
      schoolId,
      email: owner.email,
      keepPrevious: false,
    });
    expect(handed.data.ok).toBe(true);
    // The invite, and the school's deal with DriveRush (owner, 2026-12-03).
    expect((await sent(owner.email)).map((e) => e.subject)).toEqual([
      "Run Journey Driving School on DriveRush: accept your invite",
      "Your agreement with DriveRush: 40% of each pass",
    ]);
    // Not theirs until they say yes (owner, 2026-11-30).
    expect((await loadSchool(ownerCookie)).data.state).toBe("not-member");
    await acceptInvite(owner.email, schoolId);
    expect((await loadSchool(ownerCookie)).data.role).toBe("owner");
    expect((await loadStaff()).data.school.setup.payments).toBe("none");
  });

  let admin = { email: "", id: "" };
  let branchId = "";

  it("the owner adds a branch and an admin; the admin is emailed", async () => {
    await asSchool(ownerCookie, {
      intent: "add-branch",
      name: "Thika Road",
      town: "Nairobi",
    });
    branchId = (await loadSchool(ownerCookie)).data.branches[0].id;
    admin = await makeAccount("journey-admin");
    const added = await asSchool(ownerCookie, {
      intent: "add-admin",
      email: admin.email,
      branchIds: [branchId],
    });
    expect(added.data.ok).toBe(true);
    expect((await sent(admin.email))[0]?.subject).toBe(
      "Journey Driving School invites you to be an admin on DriveRush",
    );
    // An account already, and still an invite they accept.
    expect(
      (await loadSchool(await signInCookies(admin.email))).data.state,
    ).toBe("not-member");
    await acceptInvite(admin.email, schoolId);
  });

  it("before its bank is approved, the school adds no students", async () => {
    const adminCookie = await signInCookies(admin.email);
    const refused = await asSchool(adminCookie, {
      intent: "add-student",
      email: `journey-early-${crypto.randomUUID().slice(0, 6)}@routes.test`,
      branchId,
    });
    expect(refused.data.ok).toBe(false);
    expect(await flashOf(refused.headers)).toMatch(
      /once DriveRush has approved your bank/,
    );
    expect((await loadSchool(adminCookie)).data.students).toHaveLength(0);
  });

  it("an admin may not send the school's bank", async () => {
    const adminCookie = await signInCookies(admin.email);
    const refused = await asSchool(adminCookie, {
      intent: "request-bank",
      bankCode: "68",
      accountNumber: "0123456789",
      accountName: "Journey Driving School Ltd",
    });
    expect(refused.status).toBe(403);
  });

  it("a bank not on Paystack's list is refused before Paystack is asked", async () => {
    const before = made;
    const refused = await asSchool(ownerCookie, {
      intent: "request-bank",
      bankCode: "999",
      accountNumber: "0123456789",
      accountName: "Journey Driving School Ltd",
    });
    expect(refused.status).toBe(400);
    expect(made).toBe(before);
  });

  it("the owner sends the bank; it waits, and staff are told", async () => {
    const asked = await asSchool(ownerCookie, {
      intent: "request-bank",
      bankCode: "68",
      // As pasted from a bank letter: the spaces and dash are dropped.
      accountNumber: "0123 4567-89",
      accountName: "Journey Driving School Ltd",
    });
    expect(asked.data.ok).toBe(true);
    // Paystack's dashboard shows the school, its owner and our ids.
    const sentToPaystack = subaccountsSent.at(-1)!;
    expect(sentToPaystack.business_name).toBe("Journey Driving School");
    expect(sentToPaystack.account_number).toBe("0123456789");
    expect(sentToPaystack.primary_contact_email).toBe(owner.email);
    // The school's deal is the subaccount's split (owner, 2026-12-11).
    expect(sentToPaystack.percentage_charge).toBe(40);
    expect(JSON.parse(sentToPaystack.metadata!)).toMatchObject({
      school_id: schoolId,
      custom_fields: expect.arrayContaining([
        expect.objectContaining({
          variable_name: "school_id",
          value: schoolId,
        }),
      ]),
    });
    // Recorded at once, before anyone checks it (school_subaccounts).
    const recorded = await serviceClient()
      .from("school_subaccounts")
      .select("source")
      .eq("code", codeOf(made))
      .single();
    expect(recorded.data?.source).toBe("bank-request");
    const loaded = (await loadSchool(ownerCookie)).data;
    const info = loaded.passInfo;
    expect(info.ready).toBe(false);
    expect(info.pending_bank_label).toBe("Equity Bank ••6789");
    // Every owner hears of it at once (owner, 2026-12-15), so a bank sent
    // from a stolen account is seen before DriveRush approves it.
    const ownerTold = (await sent(owner.email)).at(-1);
    expect(ownerTold?.subject).toBe(
      "Journey Driving School: a new bank was sent for your payouts",
    );
    expect(ownerTold?.text).toContain("Equity Bank ••6789");
    expect(ownerTold?.text).not.toContain("0123456789");
    // Earnings are streamed: a promise of the rows and the database's totals.
    expect(loaded.earnings).toBeInstanceOf(Promise);
    await expect(loaded.earnings).resolves.toEqual({
      rows: [],
      totals: {
        thisMonth: { kes: 0, learners: 0 },
        lastMonth: { kes: 0, learners: 0 },
      },
    });
    // Staff hear in the console's bell (and by email, through the queue).
    const told = await serviceClient()
      .from("notifications")
      .select("id")
      .eq("kind", "bank_to_check")
      .eq("school_id", schoolId);
    expect(told.data?.length ?? 0).toBeGreaterThan(0);
    expect((await loadStaff()).data.school.setup.payments).toBe("waiting");
  });

  it("staff approve it: the school takes payments and the owner is emailed", async () => {
    const approved = await asStaff({
      intent: "review-bank",
      schoolId,
      decision: "approve",
      note: "",
    });
    expect(approved.data.ok).toBe(true);
    const info = (await loadSchool(ownerCookie)).data.passInfo;
    expect(info.ready).toBe(true);
    expect(info.bank_label).toBe("Equity Bank ••6789");
    // Gone live: Paystack holds the deal's split, read back and recorded.
    expect(splitsSet).toContain(`${codeOf(made)} 40`);
    const split = await serviceClient()
      .from("school_subaccounts")
      .select("split_percent, active")
      .eq("code", codeOf(made))
      .single();
    expect(split.data).toMatchObject({ split_percent: 40, active: true });
    expect((await sent(owner.email)).at(-1)?.subject).toBe(
      "Journey Driving School can take payments now",
    );
  });

  it("no students until the owner accepts the deal (owner, 2026-12-11)", async () => {
    const adminCookie = await signInCookies(admin.email);
    const loaded = (await loadSchool(ownerCookie)).data;
    expect(loaded.passInfo).toMatchObject({
      ready: true,
      deal_accepted: false,
      takes_students: false,
    });
    const refused = await asSchool(adminCookie, {
      intent: "add-student",
      email: `journey-wait-${crypto.randomUUID().slice(0, 6)}@routes.test`,
      branchId,
    });
    expect(refused.data.ok).toBe(false);
    expect(await flashOf(refused.headers)).toMatch(/Accept your agreement/);
    // Only the owner says yes.
    const dealId = loaded.deals[0].id;
    const accept = (cookie: string) =>
      run(() =>
        dashboardAction(
          routeArgs({
            request: postRequest(
              `/school/${schoolId}`,
              { intent: "acknowledge-deal", dealId },
              cookie,
            ),
            params: { schoolId },
          }),
        ),
      );
    expect((await accept(adminCookie)).data.ok).toBe(false);
    expect((await accept(ownerCookie)).data.ok).toBe(true);
    expect((await loadSchool(ownerCookie)).data.passInfo.takes_students).toBe(
      true,
    );
  });

  it("the admin adds a student, who is emailed; it goes again, but not too soon", async () => {
    const adminCookie = await signInCookies(admin.email);
    const student = `journey-student-${crypto.randomUUID().slice(0, 6)}@routes.test`;
    const added = await asSchool(adminCookie, {
      intent: "add-student",
      email: student,
      branchId,
    });
    expect(added.data.ok).toBe(true);
    expect(await sent(student)).toHaveLength(1);
    const linkId = (await loadSchool(adminCookie)).data.students[0].id;
    // An inline action: plain values, as useInlineAction posts them.
    const resend = () =>
      run(() =>
        dashboardAction(
          routeArgs({
            request: postRequest(
              `/school/${schoolId}`,
              { intent: "resend-student", linkId },
              adminCookie,
            ),
            params: { schoolId },
          }),
        ),
      );

    // At once: refused, and nothing is sent.
    const tooSoon = await resend();
    expect(tooSoon.data.ok).toBe(false);
    expect(await flashOf(tooSoon.headers)).toMatch(/Wait 10 minutes/);
    expect(await sent(student)).toHaveLength(1);

    // Ten minutes later (and lapsed): sent, renewed for 30 days.
    await serviceClient()
      .from("school_student_links")
      .update({
        last_sent_at: new Date(Date.now() - 11 * 60_000).toISOString(),
        expires_at: new Date(Date.now() - 1000).toISOString(),
      })
      .eq("id", linkId);
    expect((await loadSchool(adminCookie)).data.students[0].inviteExpired).toBe(
      true,
    );
    const again = await resend();
    expect(again.data.ok).toBe(true);
    expect(await sent(student)).toHaveLength(2);
    const row = (await loadSchool(adminCookie)).data.students[0];
    expect(row.inviteExpired).toBe(false);
    expect(row.sentCount).toBe(2);
  });

  it("a live bank stays 30 days, unless staff allow an early change", async () => {
    // Its bank went live a moment ago: a new one is refused before Paystack
    // is asked, and the dashboard says from when.
    const before = made;
    const early = await asSchool(ownerCookie, {
      intent: "request-bank",
      bankCode: "68",
      accountNumber: "5555555555",
      accountName: "Journey Driving School Ltd",
    });
    expect(early.data.ok).toBe(false);
    expect(await flashOf(early.headers)).toMatch(/less than 30 days ago/);
    expect(made).toBe(before);
    expect((await loadSchool(ownerCookie)).data.bankRules?.blocked).toBe(
      "bank_too_soon",
    );
    // Staff allow one, with a reason the owner reads.
    const noReason = await asStaff({
      intent: "allow-bank-change",
      schoolId,
      note: "",
    });
    expect(noReason.data.ok).toBe(false);
    const allowed = await asStaff({
      intent: "allow-bank-change",
      schoolId,
      note: "The owner's bank closed the account.",
    });
    expect(allowed.data.ok).toBe(true);
    expect((await loadSchool(ownerCookie)).data.bankRules?.blocked).toBe(null);
  });

  it("a new bank waits while the old one is paid; turning it down switches it off", async () => {
    await asSchool(ownerCookie, {
      intent: "request-bank",
      bankCode: "68",
      accountNumber: "9876543210",
      accountName: "Journey Driving School Ltd",
    });
    expect((await loadSchool(ownerCookie)).data.passInfo.bank_label).toBe(
      "Equity Bank ••6789",
    );
    const declined = await asStaff({
      intent: "review-bank",
      schoolId,
      decision: "decline",
      note: "The account name does not match the letter.",
    });
    expect(declined.data.ok).toBe(true);
    expect(switchedOff).toContain(codeOf(made));
    const info = (await loadSchool(ownerCookie)).data.passInfo;
    expect(info.review_note).toBe(
      "The account name does not match the letter.",
    );
    expect(info.bank_label).toBe("Equity Bank ••6789");
  });

  it("a waiting bank is replaced by the next one sent, or withdrawn", async () => {
    const send = (account: string) =>
      asSchool(ownerCookie, {
        intent: "request-bank",
        bankCode: "68",
        accountNumber: account,
        accountName: "Journey Driving School Ltd",
      });
    expect((await send("1111111111")).data.ok).toBe(true);
    const first = codeOf(made);
    expect((await send("2222222222")).data.ok).toBe(true);
    // The one it replaced is switched off at once.
    expect(switchedOff).toContain(first);
    expect(
      (await loadSchool(ownerCookie)).data.passInfo.pending_bank_label,
    ).toBe("Equity Bank ••2222");
    const withdrawn = await run(() =>
      dashboardAction(
        routeArgs({
          request: postRequest(
            `/school/${schoolId}`,
            { intent: "withdraw-bank" },
            ownerCookie,
          ),
          params: { schoolId },
        }),
      ),
    );
    expect(withdrawn.data.ok).toBe(true);
    // The database marks the school; the payments function, woken after
    // the commit, switches it off on Paystack. The live bank keeps being paid.
    const info = (await loadSchool(ownerCookie)).data.passInfo;
    expect(info.pending_bank_label).toBe(null);
    expect(info.bank_label).toBe("Equity Bank ••6789");
  });

  it("the owner sets any price at or above the minimum (KES 100), with no ceiling", async () => {
    const low = await asSchool(ownerCookie, {
      intent: "set-pass-price",
      priceKes: 99,
    });
    expect(low.data.ok).toBe(false);
    const high = await asSchool(ownerCookie, {
      intent: "set-pass-price",
      priceKes: 1500,
    });
    expect(high.data.ok).toBe(true);
    expect((await loadSchool(ownerCookie)).data.passInfo.price_kes).toBe(1500);
  });

  it("changing the owner can keep the old one on as an admin", async () => {
    const next = await makeAccount("journey-next");
    const changed = await asStaff({
      intent: "hand-over",
      schoolId,
      email: next.email,
      keepPrevious: true,
    });
    expect(changed.data.ok).toBe(true);
    // Nothing changes until the new owner says yes (owner, 2026-11-30).
    await acceptInvite(next.email, schoolId);
    const { data } = await serviceClient()
      .from("school_members")
      .select("user_id, role")
      .eq("school_id", schoolId);
    expect(data).toEqual(
      expect.arrayContaining([
        { user_id: next.id, role: "owner" },
        { user_id: owner.id, role: "admin" },
      ]),
    );
  });
});

describe("a school set up for its owner by DriveRush", () => {
  const slug = `journey-${crypto.randomUUID().slice(0, 6)}`;
  let schoolId = "";
  let staffCookie = "";
  const adminEmail = `journey-held-${crypto.randomUUID().slice(0, 6)}@routes.test`;
  const ownerEmail = `journey-new-owner-${crypto.randomUUID().slice(0, 6)}@routes.test`;

  // Staff, through the same route actions the console's modals post to.
  const asStaffInSchool = (fields: Record<string, unknown>) =>
    run(() =>
      dashboardAction(
        routeArgs({
          request: postRequest(
            `/console/schools/${schoolId}/branches/add`,
            remixFields(fields),
            staffCookie,
          ),
          params: { schoolId },
        }),
      ),
    );

  it("staff add its branch and an admin; nobody is emailed yet", async () => {
    staffCookie = await signInCookies("admin@driverush.test");
    const created = await run(() =>
      consoleAction(
        routeArgs({
          request: postRequest(
            "/console/schools/new",
            remixFields({
              intent: "create-school",
              name: "Held Driving School",
              slug,
              ownerEmail: "",
            }),
            staffCookie,
          ),
          params: {},
        }),
      ),
    );
    schoolId = created.headers.get("location")!.split("/").pop()!;
    expect(
      (
        await asStaffInSchool({
          intent: "add-branch",
          name: "Ruiru",
          town: "Kiambu",
        })
      ).data.ok,
    ).toBe(true);
    const branch = await serviceClient()
      .from("school_branches")
      .select("id")
      .eq("school_id", schoolId)
      .single();
    const added = await asStaffInSchool({
      intent: "add-admin",
      email: adminEmail,
      branchIds: [branch.data!.id],
    });
    expect(added.data.ok).toBe(true);
    expect(await sent(adminEmail)).toEqual([]);
  });

  it("staff may not add its students", async () => {
    const branch = await serviceClient()
      .from("school_branches")
      .select("id")
      .eq("school_id", schoolId)
      .single();
    const refused = await asStaffInSchool({
      intent: "add-student",
      email: "never@routes.test",
      branchId: branch.data!.id,
    });
    expect(refused.status).toBe(403);
  });

  it("handing it over emails the held admin, and tells the owner what is done and left", async () => {
    const handed = await run(() =>
      schoolAction(
        routeArgs({
          request: postRequest(
            `/console/schools/${schoolId}/hand-over`,
            remixFields({
              intent: "hand-over",
              schoolId,
              email: ownerEmail,
              keepPrevious: false,
            }),
            staffCookie,
          ),
          params: { schoolId },
        }),
      ),
    );
    expect(handed.data.ok).toBe(true);
    expect((await sent(adminEmail)).map((e) => e.subject)).toEqual([
      "Held Driving School invites you to be an admin on DriveRush",
    ]);
    const [toOwner] = await sent(ownerEmail);
    expect(toOwner?.subject).toBe(
      "Run Held Driving School on DriveRush: accept your invite",
    );
    expect(toOwner?.text).toMatch(/already set up 1 branch and 1 admin/);
    expect(toOwner?.text).toMatch(
      /Left for you: your logo, your profile, your bank and your students/,
    );
  });
});
