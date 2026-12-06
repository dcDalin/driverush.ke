/**
 * Authenticator codes for the local demo staff (owner, 2026-12-06: two-step
 * sign-in for DriveRush staff). The app never makes codes; the local seed,
 * the tests and the demo personas do, as a phone's authenticator app would
 * (RFC 6238: SHA-1, 30 seconds, 6 digits, the base32 secret).
 *
 * LOCAL_STAFF_TOTP_SECRET is the secret `supabase/seeds/local_demo.sql`
 * gives su@driverush.test and admin@driverush.test (and `npm run db:seed`
 * your own su): local only, never on a hosted project. Add it to an
 * authenticator app once to sign in to the local console by hand.
 */
import { createHmac } from "node:crypto";

export const LOCAL_STAFF_TOTP_SECRET = "DRIVERUSHLOCALSTAFFTWOSTEP234567";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(secret: string): Buffer {
  const clean = secret.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
  let bits = "";
  for (const ch of clean) {
    const value = ALPHABET.indexOf(ch);
    if (value < 0) throw new Error(`Not base32: ${ch}`);
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

/** The 6-digit code for a secret at a time (now by default). */
export function totpCode(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, "0");
}
