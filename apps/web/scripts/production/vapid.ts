/**
 * Web push's VAPID keys (owner, 2026-12-12): one P-256 pair that says the
 * pushes come from DriveRush. The browser subscribes with the public key
 * (`VAPID_PUBLIC_KEY`, raw, base64url); the Edge Function signs with the
 * pair (`VAPID_KEYS`, the JSON Web Key pair `@negrel/webpush` imports).
 * Made once by `npm run setup:production` and kept: a new pair orphans every
 * subscription, so phones would have to allow notifications again.
 */
import { webcrypto } from "node:crypto";

export type VapidKeys = {
  /** `{ publicKey, privateKey }` as JSON Web Keys, serialised. */
  keys: string;
  /** The raw public key, base64url: the browser's `applicationServerKey`. */
  publicKey: string;
};

export async function makeVapidKeys(): Promise<VapidKeys> {
  const pair = await webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const [publicJwk, privateJwk, raw] = await Promise.all([
    webcrypto.subtle.exportKey("jwk", pair.publicKey),
    webcrypto.subtle.exportKey("jwk", pair.privateKey),
    webcrypto.subtle.exportKey("raw", pair.publicKey),
  ]);
  return {
    keys: JSON.stringify({ publicKey: publicJwk, privateKey: privateJwk }),
    publicKey: Buffer.from(raw).toString("base64url"),
  };
}

/** The raw public key (base64url) of a serialised pair. */
export function publicKeyOf(keys: string): string {
  const { publicKey } = JSON.parse(keys) as {
    publicKey: { x?: string; y?: string };
  };
  if (!publicKey.x || !publicKey.y)
    throw new Error("VAPID_KEYS has no public key");
  // An uncompressed P-256 point: 0x04, then x and y.
  return Buffer.concat([
    Buffer.from([4]),
    Buffer.from(publicKey.x, "base64url"),
    Buffer.from(publicKey.y, "base64url"),
  ]).toString("base64url");
}

/** Run alone: a new pair for local development (`npx tsx scripts/production/vapid.ts`). */
if (import.meta.url === `file://${process.argv[1]}`) {
  const made = await makeVapidKeys();
  console.log(`VAPID_KEYS='${made.keys}'`);
  console.log(`VAPID_PUBLIC_KEY=${made.publicKey}`);
}
