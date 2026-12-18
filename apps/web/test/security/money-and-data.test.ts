/**
 * Pen test: money, files and the database itself.
 *
 *   - Paystack's webhook and the return page: forged and stale signatures,
 *     a verify answer about another payment, a refund nobody made, someone
 *     else's reference;
 *   - the logo upload: an SVG called a PNG, a body past the limit, a picture
 *     too big to decode safely; writing the media bucket directly;
 *   - realtime: listening to another school's topic;
 *   - spam and cost: invites, checkouts and bank requests in bursts;
 *   - the API used directly by each persona: tables, functions, columns.
 */
import { createHmac } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";

import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { action as passAction } from "~/routes/pass";
import { loader as doneLoader } from "~/routes/pass-done";

import { local, serviceClient, signInWithPassword } from "../db/helpers";
import {
  flashOf,
  getRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "../routes/harness";
import { postPaystackWebhook } from "../support/payments-function";
import { TEST_PAYSTACK } from "../support/test-env";
import {
  makeAccount,
  newSchool,
  type PaystackVerdict,
  postSchool,
  rawPost,
  SECRET,
  stubNetwork,
  takePayments,
} from "./support";

let net: ReturnType<typeof stubNetwork>;

beforeAll(() => {
  net = stubNetwork();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const signed = (body: string, key = SECRET) =>
  new Request("http://localhost/api/webhooks/paystack", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": createHmac("sha512", key)
        .update(body)
        .digest("hex"),
    },
  });

/** Paystack's webhook, posted to the Edge Function `payments` (/webhook). */
const webhook = async ({ request }: { request: Request }) =>
  postPaystackWebhook(
    await request.text(),
    request.headers.get("x-paystack-signature"),
    { secretKey: SECRET, base: TEST_PAYSTACK },
  );

const hook = (request: Request) =>
  run(() => webhook(routeArgs({ request, params: {} }) as never));

async function paymentStatus(reference: string) {
  const { data } = await serviceClient()
    .from("payments")
    .select("status")
    .eq("provider_ref", reference)
    .single();
  return data!.status;
}

/** A fresh learner starts a public pass checkout; its reference. */
async function startCheckout(label: string) {
  const learner = await makeAccount(label);
  const cookie = await signInCookies(learner.email);
  const res = await run(() =>
    passAction(
      routeArgs({
        request: rawPost(
          "/pass",
          Object.entries(
            remixFields({ intent: "buy", plan: "learner_pass", level: "" }),
          ),
          cookie,
        ),
        params: {},
      }) as never,
    ),
  );
  const location = res.headers.get("location") ?? "";
  const reference = location.replace("https://checkout.paystack.com/", "");
  expect(reference).toMatch(/^dr_/);
  return { learner, cookie, reference };
}

describe("Paystack's webhook and the return page", () => {
  it("refuses a forged or missing signature", async () => {
    const { reference } = await startCheckout("sec-forged");
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference },
    });
    expect((await hook(signed(body, "sk_test_wrong"))).status).toBe(401);
    // Unsigned: refused too.
    const unsigned = signed(body);
    unsigned.headers.delete("x-paystack-signature");
    expect((await hook(unsigned)).status).toBe(401);
    expect(await paymentStatus(reference)).toBe("pending");
  });

  it("does not settle on Paystack's word about another payment", async () => {
    const { reference } = await startCheckout("sec-otherref");
    const verdict: PaystackVerdict = {
      status: "success",
      amount: 120_000,
      reference: "dr_someone_elses_payment",
    };
    net.verdicts.set(reference, verdict);
    await hook(
      signed(JSON.stringify({ event: "charge.success", data: { reference } })),
    );
    expect(await paymentStatus(reference)).toBe("pending");
  });

  it("does not take a pass away for a refund Paystack never made", async () => {
    const { reference } = await startCheckout("sec-fakerefund");
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    await hook(
      signed(JSON.stringify({ event: "charge.success", data: { reference } })),
    );
    expect(await paymentStatus(reference)).toBe("succeeded");
    // A signed body is only as good as the secret: a leaked key, a replay
    // of a refund event about another reference. Paystack is asked again.
    await hook(
      signed(
        JSON.stringify({
          event: "refund.processed",
          data: { status: "processed", transaction_reference: reference },
        }),
      ),
    );
    expect(await paymentStatus(reference)).toBe("succeeded");
    // A real refund is believed.
    net.refunds.set(reference, { status: "processed" });
    await hook(
      signed(
        JSON.stringify({
          event: "refund.processed",
          data: { status: "processed", transaction_reference: reference },
        }),
      ),
    );
    expect(await paymentStatus(reference)).toBe("refunded");
  });

  it("someone else's reference shows nothing on the return page", async () => {
    const { reference } = await startCheckout("sec-peek");
    const other = await makeAccount("sec-peeker");
    const otherCookie = await signInCookies(other.email);
    const res = await run(() =>
      doneLoader(
        routeArgs({
          request: getRequest(`/pass/done?reference=${reference}`, otherCookie),
        }) as never,
      ),
    );
    expect(res.data.state).toBe("missing");
  });

  it("a second Buy within minutes reuses the checkout", async () => {
    const { cookie, learner } = await startCheckout("sec-twice");
    const before = net.initialized.length;
    for (let i = 0; i < 3; i++) {
      await run(() =>
        passAction(
          routeArgs({
            request: rawPost(
              "/pass",
              Object.entries(
                remixFields({ intent: "buy", plan: "learner_pass", level: "" }),
              ),
              cookie,
            ),
            params: {},
          }) as never,
        ),
      );
    }
    expect(net.initialized.length).toBe(before);
    const { count } = await serviceClient()
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("payer_user_id", learner.id);
    expect(count).toBe(1);
  });
});

describe("the logo upload and the media bucket", () => {
  let school: Awaited<ReturnType<typeof newSchool>>;
  beforeAll(async () => {
    school = await newSchool("upload");
  });
  const upload = (file: Blob, name = "logo.png") =>
    postSchool(
      school.schoolId,
      rawPost(
        `/school/${school.schoolId}`,
        [
          ["intent", "upload-logo"],
          ["kind", "logo"],
          ["file", new File([file], name, { type: file.type })],
        ],
        school.ownerCookie,
      ),
    );

  it("refuses an SVG sent as a PNG", async () => {
    const svg = new Blob(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><image href="http://169.254.169.254/latest/meta-data"/><rect width="64" height="64"/></svg>',
      ],
      { type: "image/png" },
    );
    const res = await upload(svg);
    expect(res.status).toBe(400);
    expect(await flashOf(res.headers)).toMatch(/PNG, JPEG or WebP/);
  });

  it("refuses a picture too big to decode safely", async () => {
    // A tiny PNG that claims 10000 x 10000 pixels: under sharp's own
    // default limit (268 MP), far over what a logo needs, and about 300 MB
    // of memory once decoded.
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(10_000, 0);
    ihdr.writeUInt32BE(10_000, 4);
    ihdr.writeUInt8(8, 8);
    ihdr.writeUInt8(2, 9);
    const chunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])));
      return Buffer.concat([len, Buffer.from(type), data, crc]);
    };
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      chunk("IDAT", deflateSync(Buffer.alloc(4))),
      chunk("IEND", Buffer.alloc(0)),
    ]);
    const res = await upload(new Blob([png], { type: "image/png" }));
    expect(res.status).toBe(400);
    expect(await flashOf(res.headers)).toMatch(/too big|too large/i);
  });

  it("stops reading a body past the limit", async () => {
    const big = new Blob([Buffer.alloc(7 * 1024 * 1024)], {
      type: "image/png",
    });
    const request = rawPost(
      `/school/${school.schoolId}`,
      [
        ["intent", "upload-logo"],
        ["kind", "logo"],
        ["file", new File([big], "big.png", { type: "image/png" })],
      ],
      school.ownerCookie,
    );
    const sized = new Request(request, {
      headers: {
        ...Object.fromEntries(request.headers),
        "Content-Length": String(7 * 1024 * 1024 + 500),
      },
    });
    const res = await postSchool(school.schoolId, sized);
    expect(res.status).toBe(413);
  });

  it("owners, learners and staff cannot write the bucket outside its rules", async () => {
    const png = Buffer.from(
      "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
        "1f15c4890000000d49444154789c6300010000050001" +
        "0d0a2db40000000049454e44ae426082",
      "hex",
    );
    const owner = await signInWithPassword(school.owner.email);
    const asOwner = await owner.storage
      .from("school-media")
      .upload(`${school.schoolId}/logo/0123456789abcdef.png`, png, {
        contentType: "image/png",
      });
    expect(asOwner.error).not.toBeNull();
    const staff = await signInWithPassword("admin@driverush.test");
    const anywhere = await staff.storage
      .from("school-media")
      .upload(`phish/${crypto.randomUUID()}.png`, png, {
        contentType: "image/png",
      });
    expect(anywhere.error).not.toBeNull();
    const asLogo = await staff.storage
      .from("school-media")
      .upload(`${school.schoolId}/logo/fedcba9876543210.png`, png, {
        contentType: "image/png",
      });
    expect(asLogo.error, "logos go through the server").not.toBeNull();
  });
});

describe("realtime topics", () => {
  it("another school's owner hears nothing from Heltz", async () => {
    const { data } = await serviceClient()
      .from("schools")
      .select("id")
      .eq("slug", "heltz")
      .single();
    const client = await signInWithPassword("owner@topgear.test");
    const session = (await client.auth.getSession()).data.session!;
    await client.realtime.setAuth(session.access_token);
    const status = await new Promise<string>((resolve) => {
      const channel = client.channel(`school:${data!.id}`, {
        config: { private: true },
      });
      channel.subscribe((state) => {
        if (state !== "SUBSCRIBED" && state !== "CHANNEL_ERROR") return;
        resolve(state);
        void client.removeChannel(channel);
      });
      setTimeout(() => resolve("TIMED_OUT"), 10_000);
    });
    expect(status).not.toBe("SUBSCRIBED");
  });
});

describe("spam and cost", () => {
  it("a school cannot invite without end in one day", async () => {
    const school = await newSchool("burst");
    await takePayments(school.schoolId);
    const db = serviceClient();
    // private.student_invite_daily_cap()
    const cap = 500;
    const rows = Array.from({ length: cap }, (_, i) => ({
      school_id: school.schoolId,
      branch_id: school.branchId,
      email: `burst-${i}-${crypto.randomUUID().slice(0, 4)}@security.test`,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db
        .from("school_student_links")
        .insert(rows.slice(i, i + 500));
      expect(error).toBeNull();
    }
    const res = await postSchool(
      school.schoolId,
      rawPost(
        `/school/${school.schoolId}`,
        Object.entries(
          remixFields({
            intent: "add-student",
            email: "one-too-many@security.test",
            branchId: school.branchId,
          }),
        ),
        school.ownerCookie,
      ),
    );
    expect(res.status).toBe(400);
    expect(await flashOf(res.headers)).toMatch(/today/i);
  });

  // A waiting bank is replaced by the next one sent (owner, 2026-12-11: the
  // owner changes their mind without asking anyone), but each send makes a
  // Paystack subaccount, so at most five go a day (`bank_limit`).
  it("an owner's new bank replaces the waiting one, at most three in 30 days", async () => {
    const school = await newSchool("bank");
    const bank = (accountName: string) =>
      postSchool(
        school.schoolId,
        rawPost(
          `/school/${school.schoolId}`,
          Object.entries(
            remixFields({
              intent: "request-bank",
              bankCode: "68",
              accountNumber: "0123454321",
              accountName,
            }),
          ),
          school.ownerCookie,
        ),
      );
    for (const name of ["First", "Second", "Third"]) {
      const sent = await bank(`${name} Name`);
      expect(sent.data?.ok, await flashOf(sent.headers)).toBe(true);
    }
    const waiting = await serviceClient()
      .from("school_payment_settings")
      .select("pending_account_name")
      .eq("school_id", school.schoolId)
      .single();
    expect(waiting.data?.pending_account_name).toBe("Third Name");
    // Each bank is a Paystack subaccount staff check: a fourth waits a month.
    const fourth = await bank("Fourth Name");
    expect(fourth.status).toBe(400);
    expect(await flashOf(fourth.headers)).toMatch(/3 banks sent in 30 days/);
  });
});

describe("the API used directly", () => {
  it("a learner writes nothing they should not", async () => {
    const learner = await makeAccount("sec-api");
    const db = await signInWithPassword(learner.email);
    const tries = await Promise.all([
      db.from("payments").insert({
        payer_user_id: learner.id,
        amount_kes: 1,
        driverush_share_kes: 1,
        provider: "paystack",
        status: "succeeded",
        settled_at: new Date().toISOString(),
      } as never),
      db.from("learner_subscriptions").insert({
        user_id: learner.id,
        starts_at: new Date().toISOString(),
        ends_at: new Date(Date.now() + 9e10).toISOString(),
        source: "payment",
      } as never),
      db
        .from("user_roles")
        .insert({ user_id: learner.id, role: "driverush_su" } as never),
      db.rpc("grant_platform_role", {
        p_user_id: learner.id,
        p_role: "driverush_su",
      } as never),
      db.rpc("admin_create_school", {
        p_name: "Mine",
        p_slug: "sec-mine",
      } as never),
    ]);
    for (const attempt of tries) expect(attempt.error).not.toBeNull();
    const { count } = await serviceClient()
      .from("user_roles")
      .select("user_id", { count: "exact", head: true })
      .eq("user_id", learner.id)
      .neq("role", "user");
    expect(count).toBe(0);
  });

  it("a profile picture must be an https address", async () => {
    const learner = await makeAccount("sec-avatar");
    const db = await signInWithPassword(learner.email);
    const { error } = await db
      .from("profiles")
      .update({ avatar_url: "javascript:alert(document.cookie)" })
      .eq("id", learner.id);
    expect(error).not.toBeNull();
  });

  it("a non-su staff admin cannot make anyone su", async () => {
    const target = await makeAccount("sec-target");
    const admin = await signInWithPassword("admin@driverush.test");
    const { error } = await admin.rpc("grant_platform_role", {
      p_user_id: target.id,
      p_role: "driverush_su",
    } as never);
    expect(error).not.toBeNull();
  });

  it("an owner reads their payments without the raw Paystack body", async () => {
    const owner = await signInWithPassword("owner@heltz.test");
    const raw = await owner.from("payments").select("raw").limit(1);
    expect(raw.error, "the raw column is not the owner's").not.toBeNull();
    const payer = await owner.from("payments").select("payer_user_id").limit(1);
    expect(payer.error).not.toBeNull();
    const fine = await owner
      .from("payments")
      .select("id, amount_kes, school_share_kes, status")
      .limit(1);
    expect(fine.error).toBeNull();
  });

  it("a learner a school let go no longer reads the school", async () => {
    const school = await newSchool("gone");
    await takePayments(school.schoolId);
    const learner = await makeAccount("sec-gone");
    await postSchool(
      school.schoolId,
      rawPost(
        `/school/${school.schoolId}`,
        Object.entries(
          remixFields({
            intent: "add-student",
            email: learner.email,
            branchId: school.branchId,
          }),
        ),
        school.ownerCookie,
      ),
    );
    const { data: link } = await serviceClient()
      .from("school_student_links")
      .select("id, status")
      .eq("email", learner.email)
      .single();
    await postSchool(
      school.schoolId,
      rawPost(
        `/school/${school.schoolId}`,
        [
          [
            "intent",
            link!.status === "active" ? "release-student" : "cancel-student",
          ],
          ["linkId", link!.id],
        ],
        school.ownerCookie,
      ),
    );
    const db = await signInWithPassword(learner.email);
    const { data } = await db
      .from("schools")
      .select("id")
      .eq("id", school.schoolId);
    expect(data).toEqual([]);
  });

  it("anon reads no private table", async () => {
    const { url, publishableKey } = local();
    const anon = createClient(url, publishableKey, {
      auth: { persistSession: false },
    });
    for (const table of [
      "payments",
      "profiles",
      "school_student_links",
      "school_members",
      "school_member_invites",
      "school_payment_settings",
      "user_roles",
      "learner_progress",
    ]) {
      const { data } = await anon.from(table).select("*").limit(1);
      expect(data ?? [], table).toEqual([]);
    }
  });
});
