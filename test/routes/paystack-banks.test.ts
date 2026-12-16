/**
 * The bank picker (owner, 2026-12-10): `/api/paystack-banks?q=` answers the
 * dropdown's fetcher with Paystack's Kenyan banks whose name holds what was
 * typed, every bank when nothing is. Signed in only, never cached. And
 * `/api/school-bank-status` (what Paystack holds for a school's bank) is
 * staff only.
 */
import { describe, expect, it } from "vitest";

import { loader as banksLoader } from "~/routes/api/paystack-banks";
import { loader as statusLoader } from "~/routes/api/school-bank-status";

import {
  getRequest,
  makeAccount,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

function search(q: string, cookie?: string) {
  return run(() =>
    banksLoader(
      routeArgs({
        request: getRequest(
          `/api/paystack-banks?q=${encodeURIComponent(q)}`,
          cookie,
        ),
        params: {},
      }) as never,
    ),
  );
}

describe("the bank picker", () => {
  it("is for signed-in accounts only", async () => {
    expect((await search("")).status).toBe(401);
  });

  it("lists every bank by name, then narrows as they type", async () => {
    const { email } = await makeAccount("banks");
    const cookie = await signInCookies(email);
    const all = await search("", cookie);
    expect(all.status).toBe(200);
    expect(all.headers.get("Cache-Control")).toBe("private, no-store");
    const labels = all.data.items.map((i: { label: string }) => i.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
    expect(all.data.items).toContainEqual({
      value: "68",
      label: "Equity Bank",
    });

    const equ = await search("  equ ", cookie);
    expect(equ.data.q).toBe("equ");
    expect(equ.data.items).toEqual([{ value: "68", label: "Equity Bank" }]);

    // Paystack spells it "I & M"; owners type "I&M" (owner, 2026-12-16).
    expect((await search("I&M", cookie)).data.items).toEqual([
      { value: "57", label: "I & M Bank Kenya Ltd" },
    ]);

    // A wildcard typed is a letter, not "everything".
    expect((await search("%", cookie)).data.items).toEqual(all.data.items);
    expect((await search("zzz", cookie)).data.items).toEqual([]);
  });
});

describe("Paystack's side of a school's bank", () => {
  it("is for staff only", async () => {
    const { email } = await makeAccount("bank-status");
    const cookie = await signInCookies(email);
    const out = await run(() =>
      statusLoader(
        routeArgs({
          request: getRequest(
            "/api/school-bank-status?schoolId=00000000-0000-4000-8000-000000000000&which=live",
            cookie,
          ),
          params: {},
        }) as never,
      ),
    );
    expect(out.status).toBe(403);
  });
});
