/**
 * `/api/me/push` (owner, 2026-12-12): the phone that allowed notifications
 * is saved for the signed-in account (and again once a day while it stays
 * allowed, `keepPushFresh`), forgotten when turned off there, and moved
 * when the browser changes its address (the service worker's
 * `pushsubscriptionchange`). JSON in, `{ ok }` out. A resource route: no
 * page of its own.
 */
import { data } from "react-router";

import {
  removePushSubscription,
  savePushSubscription,
} from "~/database/notifications";
import { requireUser } from "~/lib/auth/require.server";
import { PushChangeSchema } from "~/schemas/notifications";

import type { Route } from "./+types/me.push";

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  if (request.method !== "POST")
    return data({ ok: false as const }, { status: 405, headers });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const parsed = PushChangeSchema.safeParse(body);
  if (!parsed.success)
    return data({ ok: false as const }, { status: 400, headers });
  const change = parsed.data;
  if (change.intent === "remove") {
    const result = await removePushSubscription(supabase, change.endpoint);
    return data({ ok: !result.error }, { headers });
  }
  if (change.replaces && change.replaces !== change.subscription.endpoint)
    await removePushSubscription(supabase, change.replaces);
  const result = await savePushSubscription(supabase, {
    endpoint: change.subscription.endpoint,
    p256dh: change.subscription.keys.p256dh,
    auth: change.subscription.keys.auth,
    userAgent: request.headers.get("User-Agent"),
  });
  return data(
    { ok: !result.error },
    { status: result.error ? 400 : 200, headers },
  );
}
