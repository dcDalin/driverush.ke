/**
 * Tests that teach (owner, 2026-11-30): each journey says who is acting and
 * what they are doing, so watching a run explains DriveRush's people and
 * their tasks.
 *
 *   await say(owner, "Owner", "Adds a student by email");
 *
 * Every `say` is a named step (in the report, the trace and UI mode). With
 * `E2E_TEACH=1` (`npm run e2e:teach`) the browser is shown, every action is
 * slowed down, and the line is drawn on the page as a caption, with a pause
 * to read it. The caption lives in a closed shadow root and takes no clicks,
 * so no locator can find it and no test behaves differently.
 */
import type { BrowserContext, Page } from "@playwright/test";
import { test } from "@playwright/test";

export const TEACHING = Boolean(process.env.E2E_TEACH);
/** How long a caption stays before the next action, in teaching mode. */
const PAUSE_MS = Number(process.env.E2E_TEACH_PAUSE ?? 1600);
const KEY = "__drE2eCaption";

/** Who acts in a journey: one colour each in the caption. */
export type Who =
  | "Guest"
  | "Learner"
  | "Phone A"
  | "Phone B"
  | "Owner"
  | "Branch admin"
  | "DriveRush staff"
  | "DriveRush su"
  | "Attacker"
  | "Time";

const COLOUR: Record<Who, string> = {
  Guest: "#5c6370",
  Learner: "#1f8a4c",
  "Phone A": "#1f8a4c",
  "Phone B": "#0f6e9f",
  Owner: "#e5243b",
  "Branch admin": "#c2410c",
  "DriveRush staff": "#6d28d9",
  "DriveRush su": "#4c1d95",
  Attacker: "#0b0d12",
  Time: "#8a6d00",
};

const installed = new WeakSet<BrowserContext>();

/**
 * Runs in the page: draws the caption kept in sessionStorage, and keeps it
 * there if React replaces what it does not own.
 */
function captionScript(key: string) {
  const w = window as unknown as Record<string, unknown>;
  if (w[key]) return;
  let root: ShadowRoot | null = null;
  let host: HTMLElement | null = null;
  const draw = () => {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const { who, what, colour } = JSON.parse(raw) as {
      who: string;
      what: string;
      colour: string;
    };
    if (!host || !host.isConnected) {
      host = document.createElement("div");
      // Above a phone's tab bar; near the bottom on a wide screen.
      const bottom = window.innerWidth < 768 ? 84 : 16;
      host.style.cssText = `position:fixed;left:0;right:0;bottom:${bottom}px;z-index:2147483647;display:flex;justify-content:center;pointer-events:none`;
      // Closed: no test locator reaches inside.
      root = host.attachShadow({ mode: "closed" });
      document.documentElement.appendChild(host);
    }
    if (!root) return;
    const safe = (text: string) => text.replace(/</g, "&lt;");
    root.innerHTML = `<div style="max-width:min(92vw,720px);margin:0 12px;padding:10px 16px;border-radius:12px;background:rgba(11,13,18,.92);color:#fff;font:600 15px/1.45 system-ui,-apple-system,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)"><span style="display:inline-block;margin-right:10px;padding:2px 9px;border-radius:999px;background:${colour};font-size:12px;letter-spacing:.04em;text-transform:uppercase">${safe(who)}</span>${safe(what)}</div>`;
  };
  w[key] = draw;
  window.setInterval(() => {
    if (!host || !host.isConnected) draw();
  }, 400);
  document.addEventListener("DOMContentLoaded", draw);
}

/** Draws the caption on every page this context loads from now on. */
async function install(context: BrowserContext) {
  if (installed.has(context)) return;
  installed.add(context);
  await context.addInitScript(captionScript, KEY);
}

/**
 * One moment of a journey: who does what. A named step always; in teaching
 * mode also a caption on each page given, and a pause to read it (no page:
 * a step only, for checks made without a browser).
 */
export async function say(pages: Page | Page[] | null, who: Who, what: string) {
  const list = pages === null ? [] : Array.isArray(pages) ? pages : [pages];
  await test.step(`${who}: ${what}`, async () => {
    if (!TEACHING || list.length === 0) return;
    for (const page of list) {
      await install(page.context());
      const caption = { who, what, colour: COLOUR[who] };
      const show = () =>
        page
          // The page already open has not run the init script: run it here.
          .evaluate(captionScript, KEY)
          .then(() =>
            page.evaluate(
              ([key, value]) => {
                sessionStorage.setItem(key, value);
                (window as unknown as Record<string, (() => void) | undefined>)[
                  key
                ]?.();
              },
              [KEY, JSON.stringify(caption)] as const,
            ),
          )
          .catch(() => undefined);
      if (page.url() === "about:blank") {
        // Not on a page yet: shown on the first one it loads.
        page.once("domcontentloaded", () => void show());
      } else {
        await show();
      }
    }
    await list[0]!.waitForTimeout(PAUSE_MS);
  });
}
