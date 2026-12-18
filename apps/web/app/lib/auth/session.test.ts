import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn(() =>
  Promise.resolve({ data: { session: { user: { id: "u1" } } } }),
);
const loaded = vi.fn();
vi.mock("~/database/supabase/browser", () => {
  loaded();
  return {
    getSupabaseBrowserClient: () => ({
      auth: { getSession, onAuthStateChange: vi.fn() },
    }),
  };
});

describe("the browser's session", () => {
  beforeEach(() => {
    vi.resetModules();
    loaded.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("with no session cookie, is signed out without loading Supabase", async () => {
    vi.stubGlobal("document", { cookie: "dr_src=tiktok; theme=dark" });
    const { sessionReady } = await import("./session");
    await expect(sessionReady()).resolves.toEqual({ status: "signed-out" });
    expect(loaded).not.toHaveBeenCalled();
  });

  it("with the cookie (or its parts), asks Supabase", async () => {
    vi.stubGlobal("document", {
      cookie:
        "theme=dark; sb-abcd-auth-token.0=base64-x; sb-abcd-auth-token.1=y",
    });
    const { sessionReady } = await import("./session");
    const state = await sessionReady();
    expect(state.status).toBe("signed-in");
    expect(loaded).toHaveBeenCalled();
  });
});
