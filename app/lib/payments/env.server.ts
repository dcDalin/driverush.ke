/**
 * Paystack settings, server only, from the checked settings
 * (`app/lib/env/schema.ts`): the secret key moves money and reads every
 * payment, so it never reaches the browser. Both are required everywhere;
 * production holds the sk_live_ key and nothing else may.
 *
 * PAYSTACK_SECRET_KEY      sk_test_… everywhere but production, sk_live_…
 *                          there.
 * PAYSTACK_WEBHOOK_SECRET  whsec_… from Developers > API configuration, for
 *                          the timestamped `Paystack-Signature` header.
 */
import { getServerEnv } from "~/lib/env/env.server";

export type PaystackEnv = {
  secretKey: string;
  webhookSecret: string | null;
  live: boolean;
};

export function getPaystackEnv(): PaystackEnv {
  const env = getServerEnv();
  return {
    secretKey: env.PAYSTACK_SECRET_KEY,
    webhookSecret: env.PAYSTACK_WEBHOOK_SECRET,
    live: env.PAYSTACK_SECRET_KEY.startsWith("sk_live_"),
  };
}
