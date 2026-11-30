/**
 * The same learner on two phones (owner, 2026-11-30: offline first, nothing
 * lost across devices). Phone A practises road signs with no connection,
 * phone B practises online; when A comes back, every graded sign reaches the
 * database exactly once, and each phone ends up with both phones' progress.
 * Real practice through the Pelican trainer (its "Knew it" and "Missed it"),
 * real events through the IndexedDB outbox, real realtime between phones.
 */
import { type BrowserContext, type Page } from "@playwright/test";

import { freshEmail, signInWithPassword, signUp } from "../support/flows";
import { serviceDb } from "../support/personas";
import { expect, say, test } from "../support/teach";

const SYNCED_USER = "driverush:synced-user";
const PELICAN = "driverush:pelican";

/** Signed in and synced: practice from here on is this learner's. */
async function synced(page: Page) {
  await expect
    .poll(() => page.evaluate((k) => localStorage.getItem(k), SYNCED_USER), {
      timeout: 20_000,
    })
    .not.toBeNull();
}

/**
 * Grades signs in the open Pelican trainer: a run started, each answer shown
 * (it reveals itself after a few seconds), graded, and the next sign waited for.
 */
async function gradeSigns(page: Page, results: "Knew it"[]) {
  await page.getByRole("button", { name: /^Start \d+ signs$/ }).click();
  const sign = page.getByRole("heading", { level: 2 }).last();
  for (const result of results) {
    const grade = page.getByRole("button", { name: result });
    await expect(grade).toBeVisible();
    const before = await sign.textContent();
    await grade.click();
    await expect(sign).not.toHaveText(before ?? "");
  }
}

/** The sign ids this phone's Pelican store has a box for. */
async function signsOnPhone(page: Page): Promise<string[]> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const saved = JSON.parse(raw) as {
      state?: { progress?: Record<string, unknown> };
    };
    return Object.keys(saved.state?.progress ?? {}).sort();
  }, PELICAN);
}

/**
 * Events waiting on this phone: in the outbox (IndexedDB) and any spilled to
 * localStorage (the outbox's code not loaded yet when offline).
 */
async function waiting(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const spilled = (
      JSON.parse(
        localStorage.getItem("driverush:outbox-spill") ?? "[]",
      ) as unknown[]
    ).length;
    const dbs = await indexedDB.databases();
    if (!dbs.some((d) => d.name === "driverush-outbox")) return spilled;
    return new Promise<number>((resolve) => {
      const open = indexedDB.open("driverush-outbox");
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains("events")) return resolve(0);
        const count = db.transaction("events").objectStore("events").count();
        count.onsuccess = () => {
          resolve(count.result + spilled);
          db.close();
        };
      };
      open.onerror = () => resolve(-1);
    });
  });
}

async function gradedInDatabase(email: string): Promise<number> {
  const db = serviceDb();
  const { data: profile } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  const { count } = await db
    .from("learner_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile!.id)
    .eq("kind", "sign_graded");
  return count ?? 0;
}

test("practice on two phones, one offline, all arrives once and both phones have it all", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const email = freshEmail("two-phones");
  const contexts: BrowserContext[] = [];
  const phone = async () => {
    const context = await browser.newContext({ baseURL });
    contexts.push(context);
    return { context, page: await context.newPage() };
  };

  const a = await phone();
  await a.page.goto("/guides");
  await signUp(a.page, email);
  await say(
    a.page,
    "Phone A",
    "The learner makes an account on their first phone",
  );
  await synced(a.page);

  const b = await phone();
  await b.page.goto("/guides");
  await signInWithPassword(b.page, email);
  await say(b.page, "Phone B", "Signs in on a second phone");
  await synced(b.page);

  // Phone A loses its signal once the trainer is open: two signs graded,
  // kept on the phone.
  await say(
    a.page,
    "Phone A",
    "Loses the signal and keeps practising: two signs, kept on the phone",
  );
  await a.page.goto("/road-signs/pelican");
  await a.page.waitForLoadState("networkidle");
  await a.context.setOffline(true);
  await gradeSigns(a.page, ["Knew it", "Knew it"]);
  await expect.poll(() => waiting(a.page)).toBeGreaterThanOrEqual(2);
  const fromA = await signsOnPhone(a.page);
  expect(fromA.length).toBeGreaterThan(0);
  expect(await gradedInDatabase(email)).toBe(0);

  // Phone B, online: one sign, sent when it can.
  await say(b.page, "Phone B", "Practises online: one sign, sent at once");
  await b.page.goto("/road-signs/pelican");
  await gradeSigns(b.page, ["Knew it"]);
  await b.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => gradedInDatabase(email), { timeout: 30_000 }).toBe(1);
  const fromB = await signsOnPhone(b.page);

  // A is back: its queue goes, each event once.
  await say(a.page, "Phone A", "Signal back: what it kept is sent, each once");
  await a.context.setOffline(false);
  await a.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => gradedInDatabase(email), { timeout: 30_000 }).toBe(3);
  await expect.poll(() => waiting(a.page), { timeout: 15_000 }).toBe(0);
  // Sending again changes nothing.
  await a.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await b.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await a.page.waitForTimeout(3000);
  expect(await gradedInDatabase(email)).toBe(3);

  // Each phone ends up with both phones' signs (merged, not overwritten).
  await say(
    [a.page, b.page],
    "Phone A",
    "Both phones end up with both phones' signs: merged, nothing lost",
  );
  for (const { page } of [a, b]) {
    await expect
      .poll(() => signsOnPhone(page), { timeout: 60_000, intervals: [2000] })
      .toEqual(expect.arrayContaining([...fromA, ...fromB]));
  }

  for (const context of contexts) await context.close();
});
