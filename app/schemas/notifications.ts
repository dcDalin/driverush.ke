/**
 * Web push (owner, 2026-12-12): what the phone sends `/api/me/push` when
 * the learner allows notifications there (save), turns them off (remove),
 * or the browser changes the phone's address (save, with the one it
 * `replaces`). The address is the push service's and always https; the
 * keys are base64url, as `PushSubscription.toJSON()` gives them. The
 * database checks the same shapes (`push_subscriptions`).
 */
import { z } from "zod";

const B64 = /^[A-Za-z0-9_=+/-]+$/;

export const PushEndpointSchema = z.url({ protocol: /^https$/ }).max(1024);

export const PushSubscriptionSchema = z.object({
  endpoint: PushEndpointSchema,
  keys: z.object({
    p256dh: z.string().regex(B64).min(80).max(100),
    auth: z.string().regex(B64).min(16).max(32),
  }),
});

export const PushChangeSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("save"),
    subscription: PushSubscriptionSchema,
    replaces: PushEndpointSchema.nullish(),
  }),
  z.object({
    intent: z.literal("remove"),
    endpoint: PushEndpointSchema,
  }),
]);
export type PushChange = z.infer<typeof PushChangeSchema>;
