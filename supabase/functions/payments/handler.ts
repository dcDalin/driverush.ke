/**
 * The Edge Function `payments` (owner, 2026-12-09): every Paystack call
 * DriveRush makes moves here, one route at a time, so the Paystack key
 * lives only in Supabase. One function for all of them (Supabase's advice:
 * few, larger functions, so one stays warm), routed by path, each route
 * with its own gate checked first:
 *
 *   POST /payments/jobs   pg_cron, with the jobs bearer secret from Vault
 *                         (`verify_jwt = false`: the secret is the gate),
 *                         compared in constant time. Body: JobsRequest.
 *
 * Kept apart from Deno.serve so `deno test` runs it with fakes.
 */
import {
  JobsRequest,
  type JobsResult,
  type Refusal,
} from "../_shared/contracts/payments.ts";
import { sameBytes } from "../_shared/email-token.ts";

export type Deps = {
  jobsSecret: string;
  jobs: (request: JobsRequest) => Promise<JobsResult>;
};

const json = (status: number, body: JobsResult | Refusal) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const refuse = (status: number, error: Refusal["error"]) =>
  json(status, { error });

function bearerIs(request: Request, secret: string): boolean {
  const header = request.headers.get("Authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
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
  return refuse(404, "not_found");
}
