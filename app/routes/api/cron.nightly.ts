/**
 * GET /api/cron/nightly: the nightly jobs, called by Vercel Cron
 * (`vercel.json`, 03:00 UTC = 06:00 in Nairobi) with
 * `Authorization: Bearer <CRON_SECRET>`; anything else is a 401. Each job
 * can run twice safely.
 *
 *   - payments still pending after half an hour: Paystack is asked again,
 *     so a missed webhook never leaves a paid learner without their pass
 *     (`lib/cron/reconcile.server.ts`);
 *   - the books: each running pass's revenue earned today, and Paystack's
 *     payouts of the last week (`lib/cron/ledger.server.ts`);
 *   - progress: stale summaries refreshed, raw events past 180 days pruned,
 *     yesterday's platform numbers kept (`lib/cron/progress.server.ts`).
 */
import { getServerEnv } from "~/lib/env/env.server";
import { timingSafeEqual } from "node:crypto";

import { importPayouts, recogniseRevenue } from "~/lib/cron/ledger.server";
import { progressNightly } from "~/lib/cron/progress.server";
import { reconcilePendingPayments } from "~/lib/cron/reconcile.server";

import type { Route } from "./+types/cron.nightly";

function authorised(request: Request) {
  const secret = getServerEnv().CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function loader({ request }: Route.LoaderArgs) {
  if (!authorised(request)) return new Response(null, { status: 401 });
  // Missed payments first, so their passes and sales are in before the books.
  const pending = await reconcilePendingPayments();
  // Payouts first, so a refund or chargeback the import finds is in the books
  // before the night's revenue is earned.
  const payouts = await importPayouts();
  const revenue = await recogniseRevenue();
  const progress = await progressNightly();
  return Response.json(
    { ok: true, pending, payouts, revenue, progress },
    { headers: { "Cache-Control": "no-store" } },
  );
}
