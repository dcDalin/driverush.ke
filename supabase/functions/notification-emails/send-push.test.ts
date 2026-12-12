/**
 * `_shared/send-push.ts` against a stand-in push service on this computer:
 * the real encryption and VAPID signature, the headers a push service reads,
 * and what each answer means (taken, gone, failed).
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { exportVapidKeys, generateVapidKeys } from "@negrel/webpush";

import { makePusher, PUSH_TTL_SECONDS } from "./send-push.ts";

const b64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** A phone's keys, as a browser makes them when it subscribes. */
async function phoneKeys() {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  return {
    p256dh: b64url(raw),
    auth: b64url(crypto.getRandomValues(new Uint8Array(16)).buffer),
  };
}

async function vapidJson() {
  const keys = await generateVapidKeys({ extractable: true });
  return JSON.stringify(await exportVapidKeys(keys));
}

const message = {
  title: "Your 6-day streak dies at midnight",
  body: "One drive. Two minutes.",
  url: "https://driverush.ke/go/drive?ch=push",
  tag: "streak_at_risk",
};

Deno.test("no pair, or a broken one: no pusher", async () => {
  assertEquals(await makePusher(undefined, "mailto:a@b.test"), null);
  assertEquals(await makePusher(await vapidJson(), undefined), null);
  assertEquals(await makePusher("{not json", "mailto:a@b.test"), null);
});

Deno.test(
  "a push is encrypted, signed and answered: taken, gone, failed",
  async () => {
    const answers = [201, 410, 500];
    const seen: { method: string; headers: Headers }[] = [];
    const bodies: number[] = [];
    const server = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      async (request) => {
        seen.push({
          method: request.method,
          headers: new Headers(request.headers),
        });
        bodies.push((await request.arrayBuffer()).byteLength);
        return new Response(null, { status: answers.shift() ?? 500 });
      },
    );
    try {
      const push = await makePusher(
        await vapidJson(),
        "mailto:hello@driverush.ke",
      );
      assert(push);
      const target = {
        id: "p1",
        endpoint: `http://127.0.0.1:${server.addr.port}/push/abc`,
        ...(await phoneKeys()),
      };
      assertEquals(await push(target, message), "ok");
      assertEquals(await push(target, message), "gone");
      assertEquals(await push(target, message), "failed");

      const first = seen[0]!;
      assertEquals(first.method, "POST");
      assertEquals(first.headers.get("Content-Encoding"), "aes128gcm");
      assertEquals(first.headers.get("TTL"), String(PUSH_TTL_SECONDS));
      assertEquals(first.headers.get("Topic"), "streak_at_risk");
      assertStringIncludes(
        first.headers.get("Authorization") ?? "",
        "vapid t=",
      );
      // Encrypted: never the words themselves.
      assert((bodies[0] ?? 0) > JSON.stringify(message).length);
    } finally {
      await server.shutdown();
    }
  },
);
