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
 * to read it.
 *
 * Teaching also shows the mouse, as a screen recording would (owner,
 * 2026-11-30: the specs teach the product team instead of recorded videos).
 * Playwright clicks where an element is, with no pointer on screen; here,
 * before each click, tick, choice or typed field, the real mouse
 * (`page.mouse.move`, https://playwright.dev/docs/api/class-mouse) goes to
 * it first, a drawn pointer glides after it, and a click shows a ring.
 *
 * Caption and pointer live in closed shadow roots and take no clicks, so no
 * locator can find them and no test behaves differently. Outside teaching
 * none of it runs.
 *
 * Specs import `test` and `expect` from here (or from `personas.ts`, built
 * on it): its worker fixture dresses every browser a run opens.
 */
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

export const TEACHING = Boolean(process.env.E2E_TEACH);
/** How long a caption stays before the next action, in teaching mode. */
const PAUSE_MS = Number(process.env.E2E_TEACH_PAUSE ?? 1600);
const KEY = "__drE2eCaption";

/** Who acts in a journey: one colour each in the caption. */
export type Who =
  /** Not signed in: reads the public pages, is sent to sign in elsewhere. */
  | "Visitor"
  | "Learner"
  /** A learner's friend, brought by their invite link. */
  | "Friend"
  | "Phone A"
  | "Phone B"
  | "Owner"
  | "Branch admin"
  | "DriveRush staff"
  | "DriveRush su"
  | "Attacker"
  | "Time";

const COLOUR: Record<Who, string> = {
  Visitor: "#5c6370",
  Learner: "#1f8a4c",
  Friend: "#0f6e9f",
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

/**
 * Runs in the page: a pointer that follows the mouse with a short glide, and
 * a ring where it presses. Where it was is kept for the next page, so a
 * navigation does not send it back to the corner.
 */
function pointerScript(key: string) {
  const w = window as unknown as Record<string, unknown>;
  if (w[key]) return;
  w[key] = true;
  const at = `${key}:at`;
  let host: HTMLElement | null = null;
  let arrow: SVGElement | null = null;
  let ring: HTMLElement | null = null;
  let pos: { x: number; y: number } | null = null;
  try {
    pos = JSON.parse(sessionStorage.getItem(at) ?? "null") as typeof pos;
  } catch {
    pos = null;
  }
  const place = (glide: boolean) => {
    if (!arrow || !pos) return;
    arrow.style.transition = glide
      ? "transform .45s cubic-bezier(.22,.8,.3,1)"
      : "none";
    // The arrow's tip is at (3, 2) in its box.
    arrow.style.transform = `translate(${pos.x - 3}px, ${pos.y - 2}px)`;
    arrow.style.opacity = "1";
  };
  const draw = () => {
    if (host?.isConnected) return;
    host = document.createElement("div");
    host.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    // Closed: no test locator reaches inside.
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      svg{position:fixed;left:0;top:0;width:28px;height:28px;opacity:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
      div{position:fixed;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid #e5243b;opacity:0}
      div.on{animation:press .55s ease-out}
      @keyframes press{from{opacity:.95;transform:scale(.3)}to{opacity:0;transform:scale(1.5)}}
    </style><div></div><svg viewBox="0 0 28 28"><path d="M3 2v21l5.6-5.3 3.6 8.3 3.7-1.6-3.6-8.1h7.7z" fill="#0b0d12" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    arrow = root.querySelector("svg");
    ring = root.querySelector("div");
    document.documentElement.appendChild(host);
    place(false);
  };
  const move = (event: PointerEvent) => {
    const first = !pos;
    pos = { x: event.clientX, y: event.clientY };
    try {
      sessionStorage.setItem(at, JSON.stringify(pos));
    } catch {
      // A page that refuses storage still shows the pointer.
    }
    draw();
    place(!first);
  };
  const press = (event: PointerEvent) => {
    move(event);
    if (!ring) return;
    ring.style.left = `${event.clientX}px`;
    ring.style.top = `${event.clientY}px`;
    ring.classList.remove("on");
    void ring.offsetWidth;
    ring.classList.add("on");
  };
  const options = { capture: true, passive: true };
  window.addEventListener("pointermove", move, options);
  window.addEventListener("pointerdown", press, options);
  // React may replace what it does not own: put it back.
  window.setInterval(draw, 400);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", draw);
  } else {
    draw();
  }
}

/** Draws the caption and the pointer on every page this context loads from now on. */
async function install(context: BrowserContext) {
  if (installed.has(context)) return;
  installed.add(context);
  await context.addInitScript(captionScript, KEY);
  await context.addInitScript(pointerScript, POINTER_KEY);
  // Pages already open have not run the init scripts.
  for (const page of context.pages()) {
    await page.evaluate(pointerScript, POINTER_KEY).catch(() => undefined);
  }
  context.on("page", glideBeforeActions);
}

const POINTER_KEY = "__drE2ePointer";
/** How long the drawn pointer takes to reach where the mouse went. */
const GLIDE_MS = 500;
const SLOW_MO = Number(process.env.E2E_SLOWMO ?? 350);

/**
 * Moves the mouse onto what is about to be used, so the pointer is seen
 * arriving before the click lands. Best effort: something not on the page
 * yet is left to the action, which waits for it as always.
 */
async function glide(locator: Locator) {
  const page = locator.page();
  try {
    await locator.scrollIntoViewIfNeeded({ timeout: 2000 });
    const box = await locator.boundingBox({ timeout: 2000 });
    if (!box) return;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // slowMo already waits after the move; top it up to the glide.
    if (SLOW_MO < GLIDE_MS) await page.waitForTimeout(GLIDE_MS - SLOW_MO);
  } catch {
    // Not there yet, or gone: the action itself decides.
  }
}

/** The actions a person does with the mouse (and typing, which starts with a click). */
const MOUSE_ACTIONS = [
  "check",
  "clear",
  "click",
  "dblclick",
  "fill",
  "hover",
  "pressSequentially",
  "selectOption",
  "setChecked",
  "uncheck",
] as const;

let glided = false;
/** Makes every locator move the mouse there first (once: they share one prototype). */
function glideBeforeActions(page: Page) {
  if (glided) return;
  glided = true;
  const proto = Object.getPrototypeOf(page.locator("html")) as Record<
    string,
    (...args: unknown[]) => Promise<unknown>
  >;
  for (const name of MOUSE_ACTIONS) {
    const original = proto[name];
    if (typeof original !== "function") continue;
    proto[name] = async function (this: Locator, ...args: unknown[]) {
      await glide(this);
      return original.apply(this, args);
    };
  }
}

/**
 * Dresses every browser context the run opens (the `page` fixture's, the
 * persona fixtures', a spec's own `browser.newContext()`), in teaching only.
 */
function teachBrowser(browser: Browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args: Parameters<Browser["newContext"]>) => {
    const context = await newContext(...args);
    await install(context);
    return context;
  };
}

export const test = base.extend<object, { teaching: boolean }>({
  teaching: [
    async ({ browser }, provide) => {
      if (TEACHING) teachBrowser(browser);
      await provide(TEACHING);
    },
    { scope: "worker", auto: true },
  ],
});

/**
 * One moment of a journey: who does what. A named step always; in teaching
 * mode also a caption on each page given, and a pause to read it (no page:
 * a step only, for checks made without a browser).
 */
export async function say(pages: Page | Page[] | null, who: Who, what: string) {
  const list = pages === null ? [] : Array.isArray(pages) ? pages : [pages];
  await base.step(`${who}: ${what}`, async () => {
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
