/**
 * The pen test's tools: raw requests an attacker can send (repeated fields,
 * another origin, another host), a network stub that answers for Paystack
 * and catches every email, and a fresh school with its own owner, made
 * through the real console and dashboard actions.
 */
import { vi } from "vitest";

import { action as consoleAction } from "~/routes/layouts/console-layout";
import { action as schoolAction } from "~/routes/layouts/school-layout";

import { acceptInvite, serviceClient } from "../db/helpers";
import {
  makeAccount as makeRouteAccount,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "../routes/harness";
import { answerAsPaymentsFunction } from "../support/payments-function";
import { TEST_PAYSTACK } from "../support/test-env";

export const SECRET = "sk_test_security123";

/** An account on the pen test's own domain, cleaned up after the run. */
export function freshEmail(label: string) {
  return `${label}-${crypto.randomUUID().slice(0, 8)}@security.test`;
}

export function makeAccount(label: string) {
  return makeRouteAccount(label, freshEmail(label));
}

/**
 * A form post the way a script sends it: fields in order (so one name can
 * repeat), any host in the URL, any extra headers.
 */
export function rawPost(
  path: string,
  entries: [string, string | Blob][],
  cookie?: string,
  { host = "localhost", headers = {} as Record<string, string> } = {},
) {
  const body = new FormData();
  body.set("name__confirm", "");
  for (const [key, value] of entries) body.append(key, value);
  return new Request(`http://${host}${path}`, {
    method: "POST",
    body,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers },
  });
}

export type PaystackVerdict = {
  status: string;
  amount: number;
  reference?: string;
};

/**
 * Answers for Paystack and catches every email. Everything else (Supabase)
 * goes through. Each test file calls this once in `beforeAll`.
 */
export function stubNetwork() {
  const initialized: Record<string, unknown>[] = [];
  const verdicts = new Map<string, PaystackVerdict>();
  const refunds = new Map<string, { status: string }>();
  /** Every call made to Paystack, as `METHOD /path` (a refused action makes none). */
  const paystackCalls: string[] = [];
  // Paystack's own numeric ids, one per reference (refunds are listed by it).
  const ids = new Map<string, number>();
  const idOf = (ref: string) => {
    if (!ids.has(ref)) ids.set(ref, 9_000_000 + ids.size);
    return ids.get(ref)!;
  };
  const realFetch = globalThis.fetch;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const fn = answerAsPaymentsFunction(url, init, {
        secretKey: SECRET,
        base: TEST_PAYSTACK,
      });
      if (fn) return fn;
      if (!url.startsWith(TEST_PAYSTACK)) {
        return realFetch(input, init);
      }
      const path = url.replace(TEST_PAYSTACK, "");
      paystackCalls.push(
        `${(init?.method ?? "GET").toUpperCase()} ${path.split("?")[0]}`,
      );
      if (path === "/transaction/initialize") {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        initialized.push(body);
        return json({
          status: true,
          message: "Authorization URL created",
          data: {
            authorization_url: `https://checkout.paystack.com/${String(body.reference)}`,
            access_code: "test",
            reference: body.reference,
          },
        });
      }
      if (path.startsWith("/transaction/verify/")) {
        const ref = decodeURIComponent(path.split("/transaction/verify/")[1]!);
        const verdict = verdicts.get(ref);
        if (!verdict) {
          return json({ status: false, message: "Not found" }, 400);
        }
        return json({
          status: true,
          message: "Verification successful",
          data: {
            id: idOf(ref),
            reference: verdict.reference ?? ref,
            status: verdict.status,
            amount: verdict.amount,
            currency: "KES",
            fees: 1500,
            channel: "mobile_money",
          },
        });
      }
      if (path.startsWith("/refund") && init?.method === "POST") {
        return json({
          status: true,
          message: "Refund has been queued for processing",
          data: { status: "pending" },
        });
      }
      if (path.startsWith("/refund")) {
        const id = Number(new URL(url).searchParams.get("transaction"));
        const ref = [...ids].find(([, n]) => n === id)?.[0] ?? "";
        const refund = refunds.get(ref);
        return json({
          status: true,
          message: "Refunds retrieved",
          data: refund
            ? [{ id: 1, status: refund.status, transaction: id, amount: 0 }]
            : [],
        });
      }
      if (path.startsWith("/subaccount")) {
        return json({
          status: true,
          message: "Subaccount created",
          data: {
            subaccount_code: `ACCT_sec_${crypto.randomUUID().slice(0, 8)}`,
            business_name: "Security School",
            settlement_bank: "Equity Bank",
            account_number: "0123454321",
          },
        });
      }
      if (path.startsWith("/bank")) {
        return json({
          status: true,
          message: "Banks retrieved",
          data: [{ name: "Equity Bank", code: "68", active: true }],
        });
      }
      return json({ status: false, message: `Unstubbed ${path}` }, 404);
    },
  );
  return { initialized, verdicts, refunds, paystackCalls };
}

export const postSchool = (
  schoolId: string,
  request: Request,
): Promise<{ status: number; data: any; headers: Headers }> =>
  run(() => schoolAction(routeArgs({ request, params: { schoolId } })));

export const postConsole = (
  request: Request,
): Promise<{ status: number; data: any; headers: Headers }> =>
  run(() => consoleAction(routeArgs({ request, params: {} })));

/**
 * A school of the pen test's own, handed over to a fresh owner, with one
 * branch: made the way staff and the owner make one.
 */
export async function newSchool(label: string) {
  const staff = await signInCookies("admin@driverush.test");
  const owner = await makeAccount(`${label}-owner`);
  const slug = `sec-${label}${crypto.randomUUID().slice(0, 6)}`.toLowerCase();
  const created = await postConsole(
    rawPost(
      "/console",
      Object.entries(
        remixFields({
          intent: "create-school",
          name: `Security ${label}`,
          slug,
          ownerEmail: "",
        }),
      ),
      staff,
    ),
  );
  const location = created.headers.get("location");
  if (!location) throw new Error(`create-school failed: ${created.status}`);
  const schoolId = location.split("/").pop()!;
  const handed = await postConsole(
    rawPost(
      "/console",
      Object.entries(
        remixFields({
          intent: "hand-over",
          schoolId,
          email: owner.email,
          keepPrevious: false,
        }),
      ),
      staff,
    ),
  );
  if (!handed.data?.ok) throw new Error("hand-over failed");
  // The owner says yes (owner, 2026-11-30).
  await acceptInvite(owner.email, schoolId);
  const ownerCookie = await signInCookies(owner.email);
  await postSchool(
    schoolId,
    rawPost(
      `/school/${schoolId}`,
      Object.entries(
        remixFields({ intent: "add-branch", name: "Main", town: "Nairobi" }),
      ),
      ownerCookie,
    ),
  );
  const { data: branch } = await serviceClient()
    .from("school_branches")
    .select("id")
    .eq("school_id", schoolId)
    .single();
  return {
    schoolId,
    slug,
    branchId: branch!.id,
    owner,
    ownerCookie,
    staffCookie: staff,
  };
}

/**
 * Gives a school a live bank DriveRush approved (a demo subaccount Paystack
 * never sees): it adds students only once it takes payments (owner,
 * 2026-12-11; `private.school_takes_payments`).
 */
export async function takePayments(schoolId: string) {
  const code = `PAY${schoolId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const { error } = await serviceClient()
    .from("school_payment_settings")
    .upsert({
      school_id: schoolId,
      code,
      price_kes: 700,
      paystack_subaccount_code: `ACCT_demo_${schoolId.replace(/-/g, "").slice(0, 12)}`,
      bank_label: "Demo Bank ••0000",
      is_active: true,
    });
  if (error) throw new Error(`takePayments: ${error.message}`);
  // Its owner accepted its deals (owner, 2026-12-11: no new students before).
  const accepted = await serviceClient()
    .from("school_deals")
    .update({ acknowledged_at: new Date().toISOString() })
    .eq("school_id", schoolId)
    .is("acknowledged_at", null);
  if (accepted.error) {
    throw new Error(`takePayments: ${accepted.error.message}`);
  }
}

/** The state of a student link, read past row level security. */
export async function linkStatus(linkId: string) {
  const { data } = await serviceClient()
    .from("school_student_links")
    .select("status, branch_id")
    .eq("id", linkId)
    .single();
  return data;
}
