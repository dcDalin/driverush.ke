import { describe, expect, it, vi } from "vitest";

import {
  adminEmail,
  adminRemovedEmail,
  bankDecisionEmail,
  dealNoticeEmail,
  inviteWithdrawnEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
} from "./messages";
import { sendEmail } from "./send.server";

describe("email messages", () => {
  it("invites an owner to sign in with this email and accept", () => {
    const m = ownerEmail({
      school: "Heltz",
      origin: "https://driverush.ke",
    });
    expect(m.subject).toBe("Run Heltz on DriveRush: accept your invite");
    expect(m.text).toContain("Sign in with this email address");
    expect(m.text).toContain("accept the invite");
    expect(m.html).toContain('href="https://driverush.ke/school"');
  });

  it("invites an admin to accept, naming where they start", () => {
    const m = adminEmail({
      school: "Heltz",
      branches: ["Nairobi CBD", "Westlands"],
      origin: "http://localhost:5730",
    });
    expect(m.subject).toBe("Heltz invites you to be an admin on DriveRush");
    expect(m.text).toContain("starting at Nairobi CBD, Westlands");
    expect(m.text).toContain("any of its branches");
    expect(m.text).toContain("then accept the invite");
  });

  it("asks a student to join by paying through the school", () => {
    const m = studentEmail({
      school: "Heltz",
      branch: "Westlands",
      linkId: "link-1",
      origin: "https://driverush.ke",
    });
    expect(m.text).toContain("get your pass through Heltz");
    expect(m.text).toContain("https://driverush.ke/pass?invite=link-1");
  });

  it("escapes school names in the HTML", () => {
    const m = bankDecisionEmail({
      school: "A&B <Drivers>",
      approved: false,
      bank: "Equity ••1",
      note: null,
      origin: "https://driverush.ke",
    });
    expect(m.html).toContain("A&amp;B &lt;Drivers&gt;");
    expect(m.html).not.toContain("<Drivers>");
  });

  it("has no em dashes (house rule)", () => {
    const all = [
      ownerEmail({ school: "S", origin: "o" }),
      adminEmail({ school: "S", branches: ["B"], origin: "o" }),
      studentEmail({ school: "S", branch: null, linkId: "l", origin: "o" }),
      adminRemovedEmail({ school: "S", origin: "o" }),
      studentReleasedEmail({ school: "S", origin: "o" }),
      inviteWithdrawnEmail({ school: "S", origin: "o" }),
    ];
    for (const m of all) {
      expect(m.text).not.toContain("—");
      expect(m.html).not.toContain("—");
    }
  });
});

describe("sendEmail", () => {
  const email = { to: "a@b.test", subject: "Hi", text: "t", html: "<p>t</p>" };

  it("sends through Resend when a key is set", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const r = await sendEmail(email, {
      source: { RESEND_API_KEY: "re_test1", EMAIL_FROM: "DR <x@y.test>" },
      fetchFn: f,
    });
    expect(r).toEqual({ sent: true, via: "resend" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: "DR <x@y.test>",
      to: ["a@b.test"],
    });
  });

  it("sends to the local Mailpit without a key", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const r = await sendEmail(email, {
      source: { MAILPIT_URL: "http://127.0.0.1:54724" },
      fetchFn: f,
    });
    expect(r.via).toBe("mailpit");
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe(
      "http://127.0.0.1:54724/api/v1/send",
    );
  });

  it("never throws when sending fails", async () => {
    const f = vi.fn(async () => new Response("no", { status: 500 }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await sendEmail(email, {
      source: { RESEND_API_KEY: "re_test1" },
      fetchFn: f,
    });
    expect(r.sent).toBe(false);
    spy.mockRestore();
  });

  it("sends nothing with no settings", async () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    const r = await sendEmail(email, { source: {} });
    expect(r).toEqual({ sent: false, via: "none" });
    spy.mockRestore();
  });
});

describe("a school's deal (DealNotice)", () => {
  const input = {
    school: "Heltz",
    percent: 20,
    minPriceKes: 100,
    startsOn: "2026-12-03",
    endsOn: "2027-06-03",
    note: null,
    priceKes: 700,
    schoolId: "school-1",
    origin: "https://driverush.ke",
  };

  it("says the deal in plain words, with the agreement's link", () => {
    const m = dealNoticeEmail({ ...input, first: true });
    expect(m.subject).toBe("Your agreement with DriveRush: 20% of each pass");
    expect(m.text).toContain("DriveRush keeps 20% of the price of each pass");
    expect(m.text).toContain("at least KES 100");
    expect(m.text).toContain("DriveRush keeps KES 140 and you get KES 560");
    expect(m.text).toContain("from 3 December 2026 to 3 June 2027");
    expect(m.text).toContain("The agreement is attached as a PDF.");
    expect(m.html.match(/href="([^"]+)"/)?.[1]).toBe(
      "https://driverush.ke/school/school-1/agreement",
    );
    expect(m.text).not.toContain("—");
  });

  it("names a change and when it starts", () => {
    const m = dealNoticeEmail({
      ...input,
      first: false,
      startsOn: "2027-01-01",
    });
    expect(m.subject).toBe(
      "Your deal with DriveRush changes: 20% of each pass from 1 January 2027",
    );
    expect(m.html).toContain("Your deal with DriveRush is changing");
  });
});

describe("attachments", () => {
  const email = {
    to: "a@b.test",
    subject: "Deal",
    text: "t",
    html: "<p>t</p>",
    attachments: [
      {
        filename: "deal.pdf",
        contentBase64: "JVBERi0=",
        contentType: "application/pdf",
      },
    ],
  };

  it("go to Resend as base64 content", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendEmail(email, {
      source: { RESEND_API_KEY: "re_test1" },
      fetchFn: f,
    });
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).attachments).toEqual([
      {
        filename: "deal.pdf",
        content: "JVBERi0=",
        content_type: "application/pdf",
      },
    ]);
  });

  it("go to Mailpit in its own shape", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendEmail(email, {
      source: { MAILPIT_URL: "http://127.0.0.1:54724" },
      fetchFn: f,
    });
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).Attachments).toEqual([
      {
        Filename: "deal.pdf",
        Content: "JVBERi0=",
        ContentType: "application/pdf",
      },
    ]);
  });
});

describe("email links", () => {
  it("has the button as the first link (no image preload before it)", () => {
    const m = ownerEmail({
      school: "Heltz",
      origin: "https://driverush.ke",
    });
    expect(m.html).not.toContain('rel="preload"');
    expect(m.html.match(/href="([^"]+)"/)?.[1]).toBe(
      "https://driverush.ke/school",
    );
  });
});
