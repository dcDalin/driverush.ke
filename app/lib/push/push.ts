/**
 * Web push in the browser (owner, 2026-12-12): whether this phone can take
 * DriveRush's notifications, asking for them, and keeping the phone saved
 * for the signed-in account (`/api/me/push`, `push_subscriptions`). The
 * service worker shows them (`public/sw.js`, push and notificationclick).
 *
 *   - unsupported:   no push in this browser (old browsers, in-app ones);
 *   - install-first: Safari on an iPhone or iPad, outside the installed
 *                    app: Apple allows push only from the home screen;
 *   - blocked:       the learner said no in the browser's own prompt (only
 *                    the browser's settings can undo it);
 *   - off:           can ask, or allowed but this account has no phone here;
 *   - on:            this phone is saved and takes pushes.
 *
 * Never asked on a first visit: the learner taps Allow on a card first
 * (`PushOptIn`), so the browser's prompt only ever answers a yes. "Not
 * now" is kept 14 days (`notNow`). Signing out unsubscribes this phone
 * (`forgetPush`), so the next person on it hears nothing of the last
 * account; the database deletes the dead address the next time it sends.
 */
import { clientEnv } from "~/lib/env/client";
import { isInstalled, isIosSafari } from "~/lib/install";

export type PushState =
  "unsupported" | "install-first" | "blocked" | "off" | "on";

const NOT_NOW_KEY = "driverush:push-not-now";
const SAVED_KEY = "driverush:push-saved";
export const ASK_AGAIN_DAYS = 14;
const DAY_MS = 86_400_000;

function supported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** The VAPID public key (base64url) as the bytes `subscribe` wants. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  try {
    // A worker still installing on a first visit: wait, but not forever.
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((r) => setTimeout(() => r(null), 5000)),
    ]);
  } catch {
    return null;
  }
}

async function current(): Promise<PushSubscription | null> {
  const reg = await registration();
  return (await reg?.pushManager.getSubscription().catch(() => null)) ?? null;
}

/** Where this phone stands. */
export async function pushState(): Promise<PushState> {
  if (!supported()) {
    return isIosSafari() && !isInstalled() ? "install-first" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  return (await current()) ? "on" : "off";
}

async function post(body: unknown): Promise<boolean> {
  try {
    const res = await fetch("/api/me/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return false;
    return ((await res.json()) as { ok?: boolean }).ok === true;
  } catch {
    return false;
  }
}

function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: asked again next time, nothing worse.
  }
}

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function save(sub: PushSubscription, userId: string): Promise<boolean> {
  const ok = await post({ intent: "save", subscription: sub.toJSON() });
  if (ok) remember(SAVED_KEY, `${userId}:${Math.floor(Date.now() / DAY_MS)}`);
  return ok;
}

/**
 * Asks the browser (after the learner's tap) and saves this phone for the
 * account. Answers where the phone stands after.
 */
export async function turnOnPush(userId: string): Promise<PushState> {
  if (!supported()) return pushState();
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    return permission === "denied" ? "blocked" : "off";
  const reg = await registration();
  if (!reg) return "off";
  try {
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(clientEnv().VAPID_PUBLIC_KEY),
      }));
    remember(NOT_NOW_KEY, null);
    return (await save(sub, userId)) ? "on" : "off";
  } catch {
    return "off";
  }
}

/** Turned off on this phone: forgotten by the account and the browser. */
export async function turnOffPush(): Promise<void> {
  const sub = await current();
  if (!sub) return;
  await post({ intent: "remove", endpoint: sub.endpoint });
  await sub.unsubscribe().catch(() => false);
  remember(SAVED_KEY, null);
}

/** Signed out: this phone stops taking the account's pushes. */
export async function forgetPush(): Promise<void> {
  if (!supported()) return;
  const sub = await current();
  await sub?.unsubscribe().catch(() => false);
  remember(SAVED_KEY, null);
}

/**
 * Signed in with push on: the phone is saved again once a day, so the
 * database knows it is still used (it drops phones unseen for 60 days) and
 * whose it is (another account signed in here takes it over).
 */
export async function keepPushFresh(userId: string): Promise<void> {
  if (!supported() || Notification.permission !== "granted") return;
  if (recall(SAVED_KEY) === `${userId}:${Math.floor(Date.now() / DAY_MS)}`)
    return;
  const sub = await current();
  // Saved under the last account and never allowed by this one: left alone.
  const last = recall(SAVED_KEY);
  if (!sub || (last !== null && !last.startsWith(`${userId}:`))) return;
  await save(sub, userId);
}

/** "Not now" on the card: asked again after 14 days. */
export function notNow(now = Date.now()) {
  remember(NOT_NOW_KEY, String(now));
}

export function askedRecently(now = Date.now()): boolean {
  const at = Number(recall(NOT_NOW_KEY));
  return Number.isFinite(at) && at > 0 && now - at < ASK_AGAIN_DAYS * DAY_MS;
}
