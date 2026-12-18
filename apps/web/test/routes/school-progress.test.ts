/**
 * A school's view of its students' practice through its routes (owner,
 * 2026-11-30): the roster with its filters, a student's page, the CSV, and
 * nothing for another school's owner or a stranger.
 * Needs the local stack with the fixture (`npm run db:reset`): Amina is
 * enrolled with Heltz at Nairobi CBD.
 */
import { describe, expect, it } from "vitest";

import { loader as studentLoader } from "~/routes/school/student";
import { loader as rosterLoader } from "~/routes/school/students";
import { loader as csvLoader } from "~/routes/school/students-export";

import { schoolIdBySlug, serviceClient } from "../db/helpers";
import { getRequest, routeArgs, run, signInCookies } from "./harness";

async function aminaLink(schoolId: string) {
  const { data } = await serviceClient()
    .from("school_student_links")
    .select("id")
    .eq("school_id", schoolId)
    .eq("email", "amina@learner.test")
    .eq("status", "active")
    .single();
  return data!.id;
}

/** The roster the page streams (owner, 2026-12-05), as drawn. */
async function rosterOf(res: { data: { roster: Promise<unknown> } }) {
  const read = (await res.data.roster) as
    | { ok: true; value: { students: { email: string }[] } | null }
    | { ok: false; error: unknown };
  if (!read.ok) throw read.error;
  if (!read.value) throw new Error("the roster was refused");
  return read.value;
}

describe("a school's students' practice", () => {
  it("lists the roster, filtered, for the owner and the branch admin", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const owner = await signInCookies("owner@heltz.test");
    const path = `/school/${heltz}/students`;
    const all = await run(() =>
      rosterLoader(
        routeArgs({
          request: getRequest(path, owner),
          params: { schoolId: heltz },
        }),
      ),
    );
    expect(all.status).toBe(200);
    const amina = (await rosterOf(all)).students.find(
      (s: { email: string }) => s.email === "amina@learner.test",
    );
    expect(amina).toMatchObject({ pass_running: true, levels_done: 5 });

    const westlands = await signInCookies("westlands.admin@heltz.test");
    const other = await run(() =>
      rosterLoader(
        routeArgs({
          request: getRequest(path, westlands),
          params: { schoolId: heltz },
        }),
      ),
    );
    // An admin runs every branch (owner, 2026-11-30): the Westlands admin
    // sees Amina of Nairobi CBD.
    expect(
      (await rosterOf(other)).students.some(
        (s: { email: string }) => s.email === "amina@learner.test",
      ),
    ).toBe(true);

    const ready = await run(() =>
      rosterLoader(
        routeArgs({
          request: getRequest(`${path}?show=ready&sort=bogus`, owner),
          params: { schoolId: heltz },
        }),
      ),
    );
    expect(ready.status).toBe(200);
    expect(ready.data.filtered).toBe(true);
  });

  it("opens a student's page for anyone who runs their school, and no one else", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const linkId = await aminaLink(heltz);
    const path = `/school/${heltz}/students/${linkId}`;
    const owner = await signInCookies("owner@heltz.test");
    const page = await run(() =>
      studentLoader(
        routeArgs({
          request: getRequest(path, owner),
          params: { schoolId: heltz, linkId },
        }),
      ),
    );
    expect(page.status).toBe(200);
    expect(page.data.student.email).toBe("amina@learner.test");
    expect(page.data.units.length).toBeGreaterThan(0);

    const topgear = await signInCookies("owner@topgear.test");
    const refused = await run(() =>
      studentLoader(
        routeArgs({
          request: getRequest(path, topgear),
          params: { schoolId: heltz, linkId },
        }),
      ),
    );
    expect(refused.status).toBe(404);

    const westlands = await signInCookies("westlands.admin@heltz.test");
    const otherBranch = await run(() =>
      studentLoader(
        routeArgs({
          request: getRequest(path, westlands),
          params: { schoolId: heltz, linkId },
        }),
      ),
    );
    expect(otherBranch.status).toBe(200);

    const stranger = await run(() =>
      studentLoader(
        routeArgs({
          request: getRequest(path),
          params: { schoolId: heltz, linkId },
        }),
      ),
    );
    expect(stranger.status).toBe(401);
  });

  it("downloads the roster as a CSV, never cached", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const owner = await signInCookies("owner@heltz.test");
    const response = (await csvLoader(
      routeArgs({
        request: getRequest(`/school/${heltz}/students.csv`, owner),
        params: { schoolId: heltz },
      }),
    )) as Response;
    expect(response.headers.get("content-type")).toMatch(/^text\/csv/);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const text = await response.text();
    expect(text).toContain("amina@learner.test");
    expect(text.split("\r\n")[0]).toMatch(/Name,Email,Branch/);

    const topgear = await signInCookies("owner@topgear.test");
    const refused = await run(() =>
      csvLoader(
        routeArgs({
          request: getRequest(`/school/${heltz}/students.csv`, topgear),
          params: { schoolId: heltz },
        }),
      ),
    );
    expect([403, 404]).toContain(refused.status);
  });
});
