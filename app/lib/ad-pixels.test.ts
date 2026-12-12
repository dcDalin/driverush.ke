import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ENV = {
  APP_ENV: "development",
  SUPABASE_URL: "http://127.0.0.1:54721",
  SUPABASE_PUBLISHABLE_KEY: "pk",
  POSTHOG_PROJECT_TOKEN: "phc",
  POSTHOG_HOST: "https://us.i.posthog.com",
  GA_MEASUREMENT_ID: "G-TEST",
  META_PIXEL_ID: "1000000000000000",
  TIKTOK_PIXEL_ID: "TESTPIXEL000000000",
  VAPID_PUBLIC_KEY: "B".repeat(87),
};

/** A page with just enough of a browser for the pixels' snippets. */
function fakePage(pathname = "/start") {
  const store = new Map<string, string>();
  const scripts: string[] = [];
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  const document = {
    createElement: () => ({ async: false, src: "" }),
    head: { appendChild: (el: { src: string }) => void scripts.push(el.src) },
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", {
    location: { pathname },
    document,
  });
  vi.stubGlobal("ENV", ENV);
  return { store, scripts };
}

describe("ad pixels", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("never run in test, nor on the tools, the school dashboard or the console", async () => {
    const { pixelsAllowedHere } = await import("./ad-pixels");
    expect(pixelsAllowedHere("/start", "test")).toBe(false);
    expect(pixelsAllowedHere("/console/pricing", "production")).toBe(false);
    expect(pixelsAllowedHere("/school/abc", "production")).toBe(false);
    expect(pixelsAllowedHere("/tools/og", "development")).toBe(false);
    expect(pixelsAllowedHere("/start", "production")).toBe(true);
  });

  it("send nothing without Allow, and nothing after No thanks", async () => {
    const page = fakePage();
    const { adEvent, readAdConsent, setAdConsent } =
      await import("./ad-pixels");
    expect(readAdConsent()).toBeNull();
    adEvent("CompleteRegistration");
    setAdConsent("no");
    adEvent("Purchase", { value: 10, eventId: "dr_x" });
    expect(page.store.get("dr:ad-consent")).toBe("no");
    expect(page.scripts).toEqual([]);
  });

  it("load both after Allow", async () => {
    const page = fakePage();
    const { setAdConsent } = await import("./ad-pixels");
    setAdConsent("yes");
    expect(page.scripts).toEqual([
      "https://connect.facebook.net/en_US/fbevents.js",
      "https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=TESTPIXEL000000000&lib=ttq",
    ]);
  });

  it("never load on the console, even after Allow", async () => {
    const page = fakePage("/console/pricing");
    const { setAdConsent } = await import("./ad-pixels");
    setAdConsent("yes");
    expect(page.scripts).toEqual([]);
  });
});
