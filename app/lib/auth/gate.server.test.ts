/**
 * The wall and an account that is gone: its token still checks out
 * (`getClaims` reads the signature, not the account), so unless the wall
 * ends that session, `/sign-in` sends it back to the page, which sends it to
 * `/sign-in`, round and round (ERR_TOO_MANY_REDIRECTS).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const signOut = vi.fn(async () => ({ ok: true }));
const getMyProfile = vi.fn();
const getRequestClient = vi.fn();

vi.mock("~/database/auth/sign-in", () => ({ signOut }));
vi.mock("~/database/profiles/profile", () => ({ getMyProfile }));
vi.mock("~/lib/auth/require.server", () => ({ getRequestClient }));

const { nextFrom, readSignedIn } = await import("./gate.server");

const signedIn = {
  supabase: {},
  headers: new Headers(),
  caller: { signedIn: true, userId: "u1", role: "user" },
};

async function thrown(promise: Promise<unknown>): Promise<Response> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error("expected a redirect");
}

describe("readSignedIn", () => {
  beforeEach(() => {
    signOut.mockClear();
    getRequestClient.mockResolvedValue(signedIn);
  });

  it("signs out a session whose account is gone, then sends it to sign in", async () => {
    getMyProfile.mockResolvedValue(null);
    const url = new URL("http://localhost/home");
    const response = await thrown(readSignedIn(new Request(url), url));
    expect(signOut).toHaveBeenCalledWith(signedIn.supabase);
    expect(response.headers.get("Location")).toBe("/sign-in?next=%2Fhome");
  });

  it("leaves a session with an account alone", async () => {
    getMyProfile.mockResolvedValue({ onboarded: true });
    const url = new URL("http://localhost/home");
    await readSignedIn(new Request(url), url);
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("nextFrom", () => {
  it("returns to the page, not the router's data request", () => {
    // A client move to /pass asks /pass.data?_routes=…; the middleware has
    // already taken off the `.data`.
    const url = new URL(
      "https://driverush.ke/pass?_routes=signed-in-site%2Croutes%2Fpass",
    );
    expect(nextFrom(url)).toBe("/pass");
    expect(
      nextFrom(new URL("https://driverush.ke/pass?invite=abc&_routes=x")),
    ).toBe("/pass?invite=abc");
  });
});
