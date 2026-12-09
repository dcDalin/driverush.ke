/**
 * The site's Paystack calls: the shared client
 * (`supabase/functions/_shared/paystack/client.ts`, also the Edge Function
 * `payments`'s) pointed at this server's Paystack address. Supabase takes
 * these over step by step (owner, 2026-12-09: Supabase does the work,
 * Vercel presents); until then the site keeps the signatures it had.
 */
import { getServerEnv } from "~/lib/env/env.server";
import {
  createRefund as createRefundWith,
  createSubaccount as createSubaccountWith,
  deactivateSubaccount as deactivateSubaccountWith,
  type InitializeInput,
  initializeTransaction as initializeTransactionWith,
  listKenyanBanks as listKenyanBanksWith,
  paystackBase,
  type PaystackConfig,
  refundProcessed as refundProcessedWith,
  verifyTransaction as verifyTransactionWith,
} from "~shared/paystack/client.ts";

export {
  fromSubunits,
  type InitializeInput,
  type KenyanBank,
  PaystackError,
  type SignatureCheck,
  toSubunits,
  type VerifiedTransaction,
  verifySignature,
} from "~shared/paystack/client.ts";

type Fetch = typeof fetch;

/**
 * Paystack's address. `PAYSTACK_API_BASE` points the end-to-end tests at a
 * local fake (`e2e/support/fake-paystack.ts`); it is honoured only for an
 * address on this computer, so no setting can send a secret key anywhere
 * else.
 */
export function paystackApi(
  base: string = getServerEnv().PAYSTACK_API_BASE,
): string {
  return paystackBase(base);
}

const config = (secretKey: string, fetchFn?: Fetch): PaystackConfig => ({
  secretKey,
  base: paystackApi(),
  ...(fetchFn ? { fetch: fetchFn } : {}),
});

export const initializeTransaction = (
  secretKey: string,
  input: InitializeInput,
  fetchFn?: Fetch,
) => initializeTransactionWith(config(secretKey, fetchFn), input);

export const verifyTransaction = (
  secretKey: string,
  reference: string,
  fetchFn?: Fetch,
) => verifyTransactionWith(config(secretKey, fetchFn), reference);

export const listKenyanBanks = (secretKey: string, fetchFn?: Fetch) =>
  listKenyanBanksWith(config(secretKey, fetchFn));

export const createSubaccount = (
  secretKey: string,
  input: { businessName: string; bankCode: string; accountNumber: string },
  fetchFn?: Fetch,
) => createSubaccountWith(config(secretKey, fetchFn), input);

export const deactivateSubaccount = (
  secretKey: string,
  subaccountCode: string,
  fetchFn?: Fetch,
) => deactivateSubaccountWith(config(secretKey, fetchFn), subaccountCode);

export const refundProcessed = (
  secretKey: string,
  reference: string,
  fetchFn?: Fetch,
) => refundProcessedWith(config(secretKey, fetchFn), reference);

export const createRefund = (
  secretKey: string,
  reference: string,
  fetchFn?: Fetch,
) => createRefundWith(config(secretKey, fetchFn), reference);
