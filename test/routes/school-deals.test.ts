/**
 * A school's deal through the routes (owner, 2026-12-03), on a fresh school
 * and fresh accounts, with the real local Mailpit (nothing is stubbed):
 *
 *   staff create the school with its deal (the cut is checked), its owner
 *   is emailed the invite and the DealNotice with the agreement PDF
 *   attached; staff change the deal (the owner is emailed again); the
 *   dashboard's frame reads the deals for the Agreement page; only the
 *   owner says they read it; the PDF route serves the agreement to the
 *   school's people and to no one else.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { action as dealAction } from "~/routes/console/school-deal";
import { action as newSchoolAction } from "~/routes/console/school-new";
import { loader as layoutLoader } from "~/routes/layouts/school-layout";
import { action as agreementAction } from "~/routes/school/agreement";
import { loader as pdfLoader } from "~/routes/school/agreement-pdf";

import { acceptInvite, serviceClient } from "../db/helpers";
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

// The deal's email is queued by the database and sent by the local stack's
// Edge Function `notification-emails` a moment after the change commits
// (owner, 2026-12-09): it lands in the local Mailpit.
const MAILPIT = "http://127.0.0.1:54724";

/** Waits for something the email function does after the change. */
async function until<T>(read: () => Promise<T>, ok: (value: T) => boolean) {
  let value = await read();
  for (let i = 0; i < 60 && !ok(value); i++) {
    await new Promise((r) => setTimeout(r, 250));
    value = await read();
  }
  return value;
}

type MailpitSummary = { ID: string; Subject: string; Attachments: number };
type MailpitMessage = {
  Subject: string;
  Text: string;
  HTML: string;
  Attachments: { FileName: string; ContentType: string; PartID: string }[];
};

/** The emails Mailpit holds for one address, newest first. */
async function inbox(to: string): Promise<MailpitSummary[]> {
  const res = await fetch(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
  );
  const body = (await res.json()) as { messages: MailpitSummary[] };
  return body.messages;
}

async function message(id: string): Promise<MailpitMessage> {
  return (await (
    await fetch(`${MAILPIT}/api/v1/message/${id}`)
  ).json()) as MailpitMessage;
}

/** A part of a message (an attachment) as bytes. */
async function part(id: string, partId: string) {
  return new Uint8Array(
    await (
      await fetch(`${MAILPIT}/api/v1/message/${id}/part/${partId}`)
    ).arrayBuffer(),
  );
}

async function dealsOf(schoolId: string) {
  const { data, error } = await serviceClient()
    .from("school_deals")
    .select("id, driverush_percent, notified_at, acknowledged_at, created_at")
    .eq("school_id", schoolId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

describe("a school's deal, end to end", () => {
  const slug = `route-${crypto.randomUUID().slice(0, 6)}`;
  let schoolId = "";
  let owner = { email: "", id: "" };
  let staffCookie = "";
  let ownerCookie = "";

  beforeAll(async () => {
    const info = await fetch(`${MAILPIT}/api/v1/info`).catch(() => null);
    if (!info?.ok) throw new Error(`Mailpit is not up at ${MAILPIT}.`);
    staffCookie = await signInCookies("admin@driverush.test");
    owner = await makeAccount("deal-owner");
  });

  const createSchool = (fields: Record<string, unknown>) =>
    run(() =>
      newSchoolAction(
        routeArgs({
          request: postRequest(
            "/console/schools/new",
            remixFields({
              intent: "create-school",
              name: "Route Deal School",
              slug,
              ownerEmail: owner.email,
              ...fields,
            }),
            staffCookie,
          ),
        }),
      ),
    );

  it("refuses a school whose cut is out of range", async () => {
    const out = await createSchool({ percent: 9, months: 6 });
    expect(out.status).toBe(400);
    expect(out.data.errors?.percent?.message).toBe("At least 10%.");
    const { data } = await serviceClient()
      .from("schools")
      .select("id")
      .eq("slug", slug);
    expect(data).toEqual([]);
  });

  it("creates the school with its deal and emails the owner the agreement", async () => {
    const out = await createSchool({ percent: 30, months: 6 });
    expect(out.status).toBe(302);
    schoolId = (out.headers.get("location") ?? "").split("/").at(-1)!;
    const deals = await dealsOf(schoolId);
    expect(deals).toHaveLength(1);
    expect(deals[0]!.driverush_percent).toBe(30);

    const mails = await until(
      () => inbox(owner.email),
      (all) =>
        all.some((m) => m.Subject.startsWith("Your agreement")) &&
        all.some((m) => m.Subject.includes("accept your invite")),
    );
    const notice = mails.find((m) =>
      m.Subject.startsWith("Your agreement with DriveRush"),
    );
    expect(notice?.Subject).toBe(
      "Your agreement with DriveRush: 30% of each pass",
    );
    expect(mails.some((m) => m.Subject.includes("accept your invite"))).toBe(
      true,
    );
    const full = await message(notice!.ID);
    expect(full.Text).toContain(
      "DriveRush keeps 30% of the price of each pass a student buys through Route Deal School.",
    );
    expect(full.Text).toContain("at least KES 100");
    expect(full.HTML).toContain(`/school/${schoolId}/agreement`);
    expect(full.Attachments).toHaveLength(1);
    expect(full.Attachments[0]).toMatchObject({
      FileName: expect.stringMatching(
        /^route-[a-z0-9]+-driverush-deal-\d{4}-\d{2}-\d{2}\.pdf$/,
      ),
      ContentType: "application/pdf",
    });
    const pdf = await part(notice!.ID, full.Attachments[0]!.PartID);
    expect(Buffer.from(pdf.slice(0, 8)).toString("latin1")).toBe("%PDF-1.4");
    // Marked sent once it went.
    const marked = await until(
      () => dealsOf(schoolId),
      (all) => all[0]?.notified_at != null,
    );
    expect(marked[0]!.notified_at).not.toBeNull();
  });

  it("changes the deal: a new one, and the owner is emailed again", async () => {
    await acceptInvite(owner.email, schoolId);
    ownerCookie = await signInCookies(owner.email);
    const out = await run(() =>
      dealAction(
        routeArgs({
          request: postRequest(
            `/console/schools/${schoolId}/payments/deal`,
            remixFields({
              intent: "set-deal",
              schoolId,
              percent: 40,
              months: 6,
              startsOn: "",
              note: "Busy season.",
            }),
            staffCookie,
          ),
          params: { schoolId },
        }),
      ),
    );
    expect(out.status).toBe(200);
    expect(await flashOf(out.headers)).toBe(
      "Deal saved. The owner is emailed the agreement.",
    );
    const deals = await until(
      () => dealsOf(schoolId),
      (all) => all[1]?.notified_at != null,
    );
    expect(deals.map((d) => d.driverush_percent)).toEqual([30, 40]);
    expect(deals[1]!.notified_at).not.toBeNull();
    const change = (
      await until(
        () => inbox(owner.email),
        (all) =>
          all.some((m) =>
            m.Subject.startsWith("Your deal with DriveRush changes"),
          ),
      )
    ).find((m) => m.Subject.startsWith("Your deal with DriveRush changes"));
    expect(change?.Subject).toMatch(
      /^Your deal with DriveRush changes: 40% of each pass from /,
    );
    expect(change?.Attachments).toBe(1);
  });

  it("refuses a change from someone who is not staff", async () => {
    const out = await run(() =>
      dealAction(
        routeArgs({
          request: postRequest(
            `/console/schools/${schoolId}/payments/deal`,
            remixFields({
              intent: "set-deal",
              schoolId,
              percent: 10,
              months: 6,
              startsOn: "",
              note: "",
            }),
            ownerCookie,
          ),
          params: { schoolId },
        }),
      ),
    );
    expect(out.status).toBeGreaterThanOrEqual(400);
    expect((await dealsOf(schoolId)).length).toBe(2);
  });

  it("gives the Agreement page every deal, through the dashboard's frame", async () => {
    const out = await run(() =>
      layoutLoader(
        routeArgs({
          request: getRequest(`/school/${schoolId}/agreement`, ownerCookie),
          params: { schoolId },
        }),
      ),
    );
    expect(out.data.state).toBe("ok");
    expect(
      out.data.deals.map(
        (d: { driverush_percent: number }) => d.driverush_percent,
      ),
    ).toEqual([40, 30]);
    expect(out.data.passInfo).toBeNull();
  });

  const acknowledge = (dealId: string, cookie: string) =>
    run(() =>
      agreementAction(
        routeArgs({
          request: postRequest(
            `/school/${schoolId}/agreement`,
            { intent: "acknowledge-deal", dealId },
            cookie,
          ),
          params: { schoolId },
        }),
      ),
    );

  it("lets only the owner say they read it", async () => {
    const [, latest] = await dealsOf(schoolId);
    const asStaff = await acknowledge(latest!.id, staffCookie);
    expect(asStaff.status).toBe(403);
    const stranger = await acknowledge(
      latest!.id,
      await signInCookies("owner@topgear.test"),
    );
    expect(stranger.status).toBe(403);
    expect((await dealsOf(schoolId))[1]!.acknowledged_at).toBeNull();

    const asOwner = await acknowledge(latest!.id, ownerCookie);
    expect(asOwner.status).toBe(200);
    expect(await flashOf(asOwner.headers)).toBe(
      "Thank you. DriveRush sees that you have read it.",
    );
    expect((await dealsOf(schoolId))[1]!.acknowledged_at).not.toBeNull();
  });

  const pdf = (cookie?: string, query = "") =>
    run(() =>
      pdfLoader(
        routeArgs({
          request: getRequest(
            `/school/${schoolId}/agreement.pdf${query}`,
            cookie,
          ),
          params: { schoolId },
        }),
      ),
    );

  it("serves the agreement as a PDF to the school's people and staff", async () => {
    const asOwner = await pdf(ownerCookie);
    expect(asOwner.status).toBe(200);
    expect(asOwner.headers.get("content-type")).toBe("application/pdf");
    expect(asOwner.headers.get("content-disposition")).toMatch(
      /^attachment; filename="route-[a-z0-9]+-driverush-deal-\d{4}-\d{2}-\d{2}\.pdf"$/,
    );
    expect(asOwner.headers.get("cache-control")).toBe("private, no-store");
    expect((await pdf(staffCookie)).status).toBe(200);
    const [first] = await dealsOf(schoolId);
    expect((await pdf(ownerCookie, `?deal=${first!.id}`)).status).toBe(200);
  });

  it("to no one else", async () => {
    expect((await pdf()).status).toBe(401);
    expect((await pdf(await signInCookies("owner@topgear.test"))).status).toBe(
      404,
    );
    // A deal of another school, asked for under this one.
    const { data: heltz } = await serviceClient()
      .from("school_deals")
      .select("id")
      .limit(1)
      .neq("school_id", schoolId)
      .single();
    expect((await pdf(ownerCookie, `?deal=${heltz!.id}`)).status).toBe(404);
  });
});
