import { describe, expect, it, vi } from "vitest";

import { SITE } from "~/lib/site";
import {
  adminEmail,
  adminRemovedEmail,
  bankChangeEmail,
  bankDecisionEmail,
  dealNoticeEmail,
  freePassEmail,
  inviteWithdrawnEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
  welcomeAdminEmail,
  welcomeLearnerEmail,
  welcomeOwnerEmail,
} from "~emails/messages.ts";
import { renderOutbound } from "~shared/emails/outbound.ts";
import { sendEmail } from "~shared/send-email.ts";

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

  it("welcomes a new owner with the guides for schools", () => {
    const m = welcomeOwnerEmail({
      fullName: "Wanjiru Kamau",
      school: "Heltz",
      schoolId: "s1",
      origin: "https://driverush.ke",
    });
    expect(m.html).toContain('href="https://driverush.ke/help"');
    expect(m.html).toContain("Help for schools");
    expect(m.text).toContain("Step-by-step guides: https://driverush.ke/help");
  });

  it("welcomes a new admin with the guides for schools", () => {
    const m = welcomeAdminEmail({
      fullName: "Achieng Otieno",
      school: "Heltz",
      schoolId: "s1",
      origin: "https://driverush.ke",
    });
    expect(m.html).toContain('href="https://driverush.ke/help"');
    expect(m.html).toContain("Help for schools");
    expect(m.text).toContain("Step-by-step guides: https://driverush.ke/help");
  });

  it("points a new owner at the help centre for schools", () => {
    const m = ownerEmail({ school: "Heltz", origin: "https://driverush.ke" });
    expect(m.html).toContain('href="https://driverush.ke/help"');
    expect(m.html).toContain("Help for schools");
    expect(m.text).toContain("Help for schools: https://driverush.ke/help");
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

  it("points a student at the help centre's guide to joining", () => {
    const m = studentEmail({
      school: "Heltz",
      branch: null,
      linkId: "link-1",
      origin: "https://driverush.ke",
    });
    const guide = "https://driverush.ke/help/how-your-students-join";
    expect(m.html).toContain(`href="${guide}"`);
    expect(m.html).toContain("How to join your school");
    expect(m.text).toContain(`How to join your school: ${guide}`);
  });

  it("points a school at the right guide for its bank decision", () => {
    const base = {
      school: "Heltz",
      bank: "Equity ••1",
      note: null,
      origin: "https://driverush.ke",
    };
    const yes = bankDecisionEmail({ ...base, approved: true });
    const paid = "https://driverush.ke/help/how-you-get-paid";
    expect(yes.html).toContain(`href="${paid}"`);
    expect(yes.text).toContain(`How you get paid: ${paid}`);
    const no = bankDecisionEmail({ ...base, approved: false });
    const bank = "https://driverush.ke/help/add-your-bank";
    expect(no.html).toContain(`href="${bank}"`);
    expect(no.text).toContain(`Add your bank: ${bank}`);
  });

  it("points a released student at the guide to a release", () => {
    const m = studentReleasedEmail({
      school: "Heltz",
      origin: "https://driverush.ke",
    });
    const guide = "https://driverush.ke/help/move-or-release-a-student";
    expect(m.html).toContain(`href="${guide}"`);
    expect(m.text).toContain(`When a school releases a student: ${guide}`);
  });

  it("points a withdrawn invite at the guide to invites", () => {
    const m = inviteWithdrawnEmail({
      school: "Heltz",
      origin: "https://driverush.ke",
    });
    const guide = "https://driverush.ke/help/invites-and-statuses";
    expect(m.html).toContain(`href="${guide}"`);
    expect(m.text).toContain(`How invites work: ${guide}`);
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
      ...(["requested", "set"] as const).map((state) =>
        bankChangeEmail({
          school: "S",
          schoolId: "s",
          bank: "B ••1",
          accountName: null,
          state,
          at: "2026-12-15T12:36:00Z",
          origin: "o",
        }),
      ),
      welcomeLearnerEmail({
        fullName: "A B",
        username: "a",
        inviteCode: "K7MQ3XRA",
        origin: "o",
      }),
      welcomeOwnerEmail({
        fullName: "A",
        school: "S",
        schoolId: "s",
        origin: "o",
      }),
      welcomeAdminEmail({
        fullName: "A",
        school: "S",
        schoolId: "s",
        origin: "o",
      }),
      freePassEmail({ inviteId: "i", fullName: null, months: 3, origin: "o" }),
    ];
    for (const m of all) {
      expect(m.text).not.toContain("—");
      expect(m.html).not.toContain("—");
    }
  });
});

describe("a school's bank changing (bank_change)", () => {
  // As the database queues it (private.email_bank_change): the masked label,
  // never an account number, and the moment as timestamptz JSON.
  const queued = (state: "requested" | "set") =>
    renderOutbound(
      {
        id: `email-${state}`,
        kind: "bank_change",
        to: "owner@heltz.test",
        params: {
          school: "Heltz",
          schoolId: "6f1d1b0e-8a63-4d7e-9a3f-2a8f0c4b5e11",
          bank: "Equity Bank Kenya Ltd ••3868",
          accountName: "Heltz Driving School Ltd",
          state,
          at: "2026-12-15T12:36:05.123456+00:00",
        },
      },
      "https://driverush.ke/",
    );
  const passes =
    "https://driverush.ke/school/6f1d1b0e-8a63-4d7e-9a3f-2a8f0c4b5e11/passes";

  it("tells the owner a bank was sent, and that DriveRush checks it first", () => {
    const m = queued("requested")!;
    expect(m.to).toBe("owner@heltz.test");
    expect(m.idempotencyKey).toBe("outbound/email-requested");
    expect(m.subject).toBe("Heltz: a new bank was sent for your payouts");
    expect(m.text).toContain(
      "On 15 December 2026 at 15:36 Nairobi time, a new bank was sent for Heltz from an owner's account: Equity Bank Kenya Ltd ••3868, in the name of Heltz Driving School Ltd.",
    );
    expect(m.text).toContain(
      "DriveRush checks it with you before any money goes there.",
    );
    expect(m.text).toContain(
      `If this was not you, call DriveRush at once on ${SITE.contact.phoneDisplay} or email ${SITE.contact.email}, and change your DriveRush password.`,
    );
    expect(m.html.match(/href="([^"]+)"/)?.[1]).toBe(passes);
    expect(m.text).toContain(
      "Add your bank: https://driverush.ke/help/add-your-bank",
    );
  });

  it("tells the owner DriveRush set a bank, live now", () => {
    const m = queued("set")!;
    expect(m.subject).toBe("Heltz: DriveRush changed the bank you are paid to");
    expect(m.text).toContain(
      "On 15 December 2026 at 15:36 Nairobi time, DriveRush set the bank Heltz is paid to: Equity Bank Kenya Ltd ••3868, in the name of Heltz Driving School Ltd.",
    );
    expect(m.text).toContain(
      "It is live now: your share of every new payment goes to this bank.",
    );
    expect(m.text).toContain(
      "If you did not ask DriveRush for this, call DriveRush at once",
    );
    expect(m.text).toContain("change your DriveRush password");
    expect(m.html.match(/href="([^"]+)"/)?.[1]).toBe(passes);
  });

  it("never shows an account number", () => {
    for (const m of [queued("requested")!, queued("set")!]) {
      // The school's id in links and the HTML's styling aside, no run of
      // five or more digits anywhere.
      const words = `${m.subject}\n${m.text}\n${m.html}`
        .replace(
          /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
          "",
        )
        .replace(/style="[^"]*"|<!--[\s\S]*?-->/g, "");
      expect(words).not.toMatch(/\d{5,}/);
    }
  });

  it("reads without an account name, and refuses unknown params", () => {
    const m = bankChangeEmail({
      school: "Heltz",
      schoolId: "s1",
      bank: "KCB ••4321",
      accountName: null,
      state: "set",
      at: "2026-12-15T12:36:00Z",
      origin: "https://driverush.ke",
    });
    expect(m.text).toContain("is paid to: KCB ••4321.");
    expect(
      renderOutbound(
        {
          id: "x",
          kind: "bank_change",
          to: "a@b.test",
          params: { school: "Heltz", bank: "KCB ••4321", state: "moved" },
        },
        "https://driverush.ke",
      ),
    ).toBeNull();
  });
});

describe("welcome emails", () => {
  it("greets a learner by first name and starts them at home", () => {
    const m = welcomeLearnerEmail({
      fullName: "Wanjiku Kamau",
      username: "wanjiku",
      inviteCode: "K7MQ3XRA",
      origin: "https://driverush.ke",
    });
    expect(m.subject).toBe(
      "Welcome to DriveRush, Wanjiku! Let's get you test-ready",
    );
    expect(m.text).toContain("Karibu, Wanjiku!");
    expect(m.text).toContain("@wanjiku");
    expect(m.text).toContain("1. Drive the Model Town Board");
    expect(m.tags).toEqual([{ name: "kind", value: "welcome_learner" }]);
    // Their own invite link, with what it earns and a WhatsApp message.
    expect(m.text).toContain("https://driverush.ke/i/K7MQ3XRA");
    expect(m.text).toContain("you get 7 days of the full course free");
    expect(m.html).toContain(
      encodeURIComponent("https://driverush.ke/i/K7MQ3XRA"),
    );
    // The button is the email's first link.
    expect(m.html.match(/href="([^"]+)"/)?.[1]).toBe(
      "https://driverush.ke/home",
    );
  });

  it("still reads well with no name", () => {
    const m = welcomeLearnerEmail({
      fullName: null,
      username: null,
      inviteCode: null,
      origin: "https://driverush.ke",
    });
    expect(m.subject).toBe("Welcome to DriveRush! Let's get you test-ready");
    expect(m.text).toContain("Karibu! You're in.");
    expect(m.text).toContain("Your account is ready. We");
    expect(m.text).not.toContain("Share on WhatsApp");
  });

  it("asks everyone to get in touch, and a reply reaches a person", () => {
    const all = [
      welcomeLearnerEmail({
        fullName: "A",
        username: "a",
        inviteCode: null,
        origin: "o",
      }),
      welcomeOwnerEmail({
        fullName: "A",
        school: "S",
        schoolId: "s",
        origin: "o",
      }),
      welcomeAdminEmail({
        fullName: "A",
        school: "S",
        schoolId: "s",
        origin: "o",
      }),
    ];
    for (const m of all) {
      expect(m.replyTo).toBe(SITE.contact.email);
      expect(m.text).toContain(SITE.contact.phoneDisplay);
      expect(m.html).toContain(`tel:${SITE.contact.phone}`);
      expect(m.html).toContain(`mailto:${SITE.contact.email}`);
      expect(m.text).toContain(`Email: ${SITE.contact.email}`);
      expect(m.text).not.toContain("reply to this email");
    }
  });

  it("opens the school's dashboard for its owner and admins", () => {
    const owner = welcomeOwnerEmail({
      fullName: "Peter Otieno",
      school: "Heltz",
      schoolId: "school-1",
      origin: "https://driverush.ke",
    });
    expect(owner.subject).toBe("Welcome to DriveRush: Heltz is yours");
    expect(owner.text).toContain("Get your school ready");
    expect(owner.html).toContain('href="https://driverush.ke/school/school-1"');
    const admin = welcomeAdminEmail({
      fullName: "Achieng",
      school: "Heltz",
      schoolId: "school-1",
      origin: "https://driverush.ke",
    });
    expect(admin.subject).toBe("Welcome to the Heltz team on DriveRush");
    expect(admin.text).toContain("You're in, Achieng!");
  });
});

describe("a free pass (free_pass_invite)", () => {
  const inviteId = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";

  it("greets them, says how long, and starts it on its own page", () => {
    const m = freePassEmail({
      inviteId,
      fullName: "Wanjiku Mwangi",
      months: 3,
      origin: "https://driverush.ke",
    });
    expect(m.subject).toBe("3 months of DriveRush, on us");
    expect(m.text).toContain("Wanjiku, here is 3 months of DriveRush");
    expect(m.text).toContain("Sign in with this email address");
    expect(m.text).toContain("only opens with this email address");
    expect(m.html).toContain(
      `href="https://driverush.ke/free-pass/${inviteId}"`,
    );
    expect(m.html).toContain("Start my 3 months");
  });

  it("reads well with no name and one month", () => {
    const m = freePassEmail({
      inviteId,
      fullName: null,
      months: 1,
      origin: "https://driverush.ke",
    });
    expect(m.subject).toBe("1 month of DriveRush, on us");
    expect(m.text).toContain("Here is 1 month of DriveRush");
  });

  it("is rendered from what the database queued, and refuses bad params", () => {
    const queued = (params: unknown) =>
      renderOutbound(
        { id: "q1", kind: "free_pass_invite", to: "t@x.test", params },
        "https://driverush.ke/",
      );
    const m = queued({ inviteId, fullName: null, months: 3 });
    expect(m?.to).toBe("t@x.test");
    expect(m?.html).toContain(`/free-pass/${inviteId}`);
    expect(queued({ inviteId, fullName: null, months: 0 })).toBeNull();
    expect(queued({ inviteId: "nope", fullName: null, months: 3 })).toBeNull();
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

  it("hands Resend the reply-to, tags and idempotency key", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendEmail(
      {
        ...email,
        replyTo: "help@y.test",
        tags: [{ name: "kind", value: "welcome_learner" }],
        idempotencyKey: "welcome-learner/u1",
      },
      { source: { RESEND_API_KEY: "re_test1" }, fetchFn: f },
    );
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get("Idempotency-Key")).toBe(
      "welcome-learner/u1",
    );
    expect(JSON.parse(String(init.body))).toMatchObject({
      reply_to: ["help@y.test"],
      tags: [{ name: "kind", value: "welcome_learner" }],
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
    const guide = "https://driverush.ke/help/your-deal-with-driverush";
    expect(m.html).toContain(`href="${guide}"`);
    expect(m.text).toContain(`Your deal with DriveRush: ${guide}`);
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
