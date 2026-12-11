/**
 * The Edge Function `payments` (owner, 2026-12-09): every Paystack call
 * DriveRush makes moves here, one route at a time, so the Paystack key
 * lives only in Supabase. One function for all of them (Supabase's advice:
 * few, larger functions, so one stays warm), routed by path, each route
 * with its own gate checked first:
 *
 *   POST /payments/jobs     pg_cron, with the jobs bearer secret from Vault,
 *                           compared in constant time. Body: JobsRequest.
 *   POST /payments/webhook  Paystack, signed over the raw body with the
 *                           secret key (webhook.ts). Answers a status only.
 *   POST /payments/confirm  the site's return page, with the learner's own
 *                           session as the bearer: their payment is read
 *                           through RLS (return-page.ts). Body:
 *                           ConfirmRequest; answer: ConfirmResult.
 *   POST /payments/checkout     the learner's checkout (CheckoutRequest).
 *   POST /payments/bank-request the school owner's bank (BankRequest).
 *   POST /payments/bank-set     su sets a school's bank (BankSet).
 *   POST /payments/bank-review  staff decide on an owner's bank (BankReview).
 *   POST /payments/bank-status  staff read what Paystack holds for a
 *                               school's bank (BankStatusRequest).
 *   POST /payments/split-sync   staff bring every subaccount of a school
 *                               in step on Paystack (SplitSyncRequest).
 *   POST /payments/refund       su refunds a payment (RefundRequest).
 *                           These seven run as the session that called them
 *                           (changes.ts) and answer CheckoutResult,
 *                           BankStatusResult or ChangeResult: done, or the
 *                           refusal to say.
 *
 * `verify_jwt = false` (config.toml): pg_cron and Paystack carry no user
 * JWT, so each route's own gate is the gate.
 *
 * Kept apart from Deno.serve so `deno test` runs it with fakes.
 */
import {
  BankRequest,
  BankReview,
  BankSet,
  BankStatusRequest,
  type BankStatusResult,
  type ChangeResult,
  CheckoutRequest,
  type CheckoutResult,
  ConfirmRequest,
  type ConfirmResult,
  JobsRequest,
  type JobsResult,
  type Refusal,
  RefundRequest,
  SplitSyncRequest,
} from "../_shared/contracts/payments.ts";
import { sameBytes } from "../_shared/email-token.ts";
import type { Caller } from "./changes.ts";

/** The changes the site asks for, each run as the caller. */
export type ChangeRoutes = {
  checkout: (request: CheckoutRequest) => Promise<CheckoutResult>;
  requestBank: (request: BankRequest) => Promise<ChangeResult>;
  setBank: (request: BankSet) => Promise<ChangeResult>;
  reviewBank: (request: BankReview) => Promise<ChangeResult>;
  bankStatus: (request: BankStatusRequest) => Promise<BankStatusResult>;
  syncSplit: (request: SplitSyncRequest) => Promise<ChangeResult>;
  refund: (request: RefundRequest) => Promise<ChangeResult>;
};

export type Deps = {
  jobsSecret: string;
  jobs: (request: JobsRequest) => Promise<JobsResult>;
  /** Paystack's event, raw: the status to answer with. */
  webhook: (raw: string, headers: Headers) => Promise<number>;
  /** The learner's payment, asked with their session (the bearer). */
  confirm: (
    token: string,
    request: ConfirmRequest,
  ) => Promise<ConfirmResult | "unauthorised" | "not_found">;
  /** Who the session is (verified), or null for none or a forged one. */
  caller: (token: string) => Promise<Caller | null>;
  /** The change routes, acting as this session. */
  changes: (token: string, caller: Caller) => ChangeRoutes;
};

/** Each change route: its body's schema, and what it runs. */
const CHANGES = {
  checkout: (routes: ChangeRoutes, body: unknown) => {
    const parsed = CheckoutRequest.safeParse(body);
    return parsed.success ? routes.checkout(parsed.data) : null;
  },
  "bank-request": (routes: ChangeRoutes, body: unknown) => {
    const parsed = BankRequest.safeParse(body);
    return parsed.success ? routes.requestBank(parsed.data) : null;
  },
  "bank-set": (routes: ChangeRoutes, body: unknown) => {
    const parsed = BankSet.safeParse(body);
    return parsed.success ? routes.setBank(parsed.data) : null;
  },
  "bank-review": (routes: ChangeRoutes, body: unknown) => {
    const parsed = BankReview.safeParse(body);
    return parsed.success ? routes.reviewBank(parsed.data) : null;
  },
  "bank-status": (routes: ChangeRoutes, body: unknown) => {
    const parsed = BankStatusRequest.safeParse(body);
    return parsed.success ? routes.bankStatus(parsed.data) : null;
  },
  "split-sync": (routes: ChangeRoutes, body: unknown) => {
    const parsed = SplitSyncRequest.safeParse(body);
    return parsed.success ? routes.syncSplit(parsed.data) : null;
  },
  refund: (routes: ChangeRoutes, body: unknown) => {
    const parsed = RefundRequest.safeParse(body);
    return parsed.success ? routes.refund(parsed.data) : null;
  },
} as const;

const isChange = (route: string): route is keyof typeof CHANGES =>
  Object.hasOwn(CHANGES, route);

const json = (
  status: number,
  body:
    | JobsResult
    | ConfirmResult
    | CheckoutResult
    | ChangeResult
    | BankStatusResult
    | Refusal,
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const refuse = (status: number, error: Refusal["error"]) =>
  json(status, { error });

function bearerOf(request: Request): string {
  const header = request.headers.get("Authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function bearerIs(request: Request, secret: string): boolean {
  const given = bearerOf(request);
  const encoder = new TextEncoder();
  return (
    given.length > 0 && sameBytes(encoder.encode(given), encoder.encode(secret))
  );
}

/** The route after the function's name: /payments/jobs is "jobs". */
export function routeOf(url: string): string | null {
  const match = new URL(url).pathname.match(/\/payments(?:\/([a-z-]+))?\/?$/);
  return match ? (match[1] ?? "") : null;
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return JSON.parse(await request.text());
  } catch {
    return undefined;
  }
}

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const route = routeOf(request.url);
  if (route === "jobs") {
    if (request.method !== "POST") return refuse(405, "method");
    if (!bearerIs(request, deps.jobsSecret)) return refuse(401, "unauthorised");
    const body = JobsRequest.safeParse(await readJson(request));
    if (!body.success) return refuse(400, "body");
    return json(200, await deps.jobs(body.data));
  }
  if (route === "webhook") {
    if (request.method !== "POST") return refuse(405, "method");
    const status = await deps.webhook(await request.text(), request.headers);
    return new Response(null, { status });
  }
  if (route === "confirm") {
    if (request.method !== "POST") return refuse(405, "method");
    const token = bearerOf(request);
    if (!token) return refuse(401, "unauthorised");
    const body = ConfirmRequest.safeParse(await readJson(request));
    if (!body.success) return refuse(400, "body");
    const answer = await deps.confirm(token, body.data);
    if (answer === "unauthorised") return refuse(401, "unauthorised");
    if (answer === "not_found") return refuse(404, "not_found");
    return json(200, answer);
  }
  if (route !== null && isChange(route)) {
    if (request.method !== "POST") return refuse(405, "method");
    const token = bearerOf(request);
    if (!token) return refuse(401, "unauthorised");
    const caller = await deps.caller(token);
    if (!caller) return refuse(401, "unauthorised");
    const answer = CHANGES[route](
      deps.changes(token, caller),
      await readJson(request),
    );
    if (!answer) return refuse(400, "body");
    return json(200, await answer);
  }
  return refuse(404, "not_found");
}
