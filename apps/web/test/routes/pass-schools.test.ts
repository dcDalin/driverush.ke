/**
 * The school search on /pass (owner, 2026-12-05): `/api/pass-schools?q=`
 * answers the dropdown's fetcher with the schools that take payments, by
 * name or code, each with its logo, towns and code. Signed in only, never
 * cached, and nothing for fewer than 2 letters or a bare wildcard.
 */
import { describe, expect, it } from "vitest";

import { loader } from "~/routes/api/pass-schools";

import {
  getRequest,
  makeAccount,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

async function search(q: string, cookie?: string) {
  return run(() =>
    loader(
      routeArgs({
        request: getRequest(
          `/api/pass-schools?q=${encodeURIComponent(q)}`,
          cookie,
        ),
        params: {},
      }) as never,
    ),
  );
}

describe("the school search", () => {
  it("is for signed-in learners only", async () => {
    const out = await search("hel");
    expect(out.status).toBe(401);
  });

  it("finds a paying school by its code or its name, with its logo", async () => {
    const { email } = await makeAccount("search");
    const cookie = await signInCookies(email);

    const byCode = await search("hel", cookie);
    expect(byCode.status).toBe(200);
    expect(byCode.headers.get("Cache-Control")).toBe("private, no-store");
    expect(byCode.data.q).toBe("hel");
    const heltz = byCode.data.items.find(
      (i: { value: string }) => i.value === "HELTZ",
    );
    expect(heltz).toMatchObject({
      value: "HELTZ",
      label: "Heltz Driving Academy",
    });
    expect(heltz.description).toContain("HELTZ");
    expect(heltz.imageUrl).toMatch(
      /\/storage\/v1\/object\/public\/school-media\//,
    );

    const byName = await search("  heltz driving ", cookie);
    expect(byName.data.q).toBe("heltz driving");
    expect(byName.data.items.map((i: { value: string }) => i.value)).toContain(
      "HELTZ",
    );
  });

  it("lists paying schools before anything is typed, and searches from one letter", async () => {
    const { email } = await makeAccount("search-open");
    const cookie = await signInCookies(email);
    const open = await search("", cookie);
    expect(open.status).toBe(200);
    expect(open.data.items.length).toBeGreaterThan(0);
    expect(open.data.items.length).toBeLessThanOrEqual(8);
    const names = open.data.items.map((i: { label: string }) => i.label);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const one = await search("h", cookie);
    expect(one.data.items.map((i: { value: string }) => i.value)).toContain(
      "HELTZ",
    );
  });

  it("finds nothing for a wildcard or no school", async () => {
    const { email } = await makeAccount("search-none");
    const cookie = await signInCookies(email);
    for (const q of ["%%", "__", "no such school anywhere"]) {
      const out = await search(q, cookie);
      expect(out.status).toBe(200);
      expect(out.data.items).toEqual([]);
    }
  });

  it("lists at most 8", async () => {
    const { email } = await makeAccount("search-many");
    const cookie = await signInCookies(email);
    const out = await search("driv", cookie);
    expect(out.data.items.length).toBeLessThanOrEqual(8);
  });
});
