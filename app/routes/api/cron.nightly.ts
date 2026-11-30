/**
 * GET /api/cron/nightly: the nightly jobs, called by Vercel Cron
 * (`vercel.json`, 03:00 UTC = 06:00 in Nairobi) with
 * `Authorization: Bearer <CRON_SECRET>`; anything else is a 401. Each job
 * can run twice safely.
 *
 *   - the books: each running pass's revenue earned today, and Paystack's
 *     payouts of the last week (`lib/cron/ledger.server.ts`).
 */
import { timingSafeEqual } from "node:crypto";

import { importPayouts, recogniseRevenue } from "~/lib/cron/ledger.server";

import type { Route } from "./+types/cron.nightly";

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function loader({ request }: Route.LoaderArgs) {
  if (!authorised(request)) return new Response(null, { status: 401 });
  // Payouts first, so a refund or chargeback the import finds is in the books
  // before the night's revenue is earned.
  const payouts = await importPayouts();
  const revenue = await recogniseRevenue();
  return Response.json(
    { ok: true, payouts, revenue },
    { headers: { "Cache-Control": "no-store" } },
  );
}
