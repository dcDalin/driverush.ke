/**
 * The console's learner pages (owner, 2026-11-30): staff list every learner
 * and open one; a learner or a school owner gets nothing.
 * Needs the local stack with the fixture (`npm run db:reset`).
 */
import { describe, expect, it } from "vitest";

import { loader as insightsLoader } from "~/routes/console/insights";
import { loader as learnerLoader } from "~/routes/console/learner";
import { loader as learnersLoader } from "~/routes/console/learners";

import { serviceClient } from "../db/helpers";
import { consoleArgs, getRequest, run, signInCookies } from "./harness";

async function userId(email: string) {
  const { data } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  return data!.id;
}

describe("console learners", () => {
  it("lists learners for staff, and opens one", async () => {
    const staff = await signInCookies("admin@driverush.test");
    const list = await run(async () =>
      learnersLoader(
        await consoleArgs({
          request: getRequest("/console/learners?q=amina", staff),
        }),
      ),
    );
    expect(list.status).toBe(200);
    // The list streams in behind its rows (owner, 2026-12-05).
    const read = await list.data.list;
    if (!read.ok) throw read.error;
    const amina = read.value.learners.find(
      (l: { email: string }) => l.email === "amina@learner.test",
    );
    expect(amina).toBeTruthy();
    expect(amina.schools.length).toBeGreaterThan(0);

    const id = await userId("amina@learner.test");
    const page = await run(async () =>
      learnerLoader(
        await consoleArgs({
          request: getRequest(`/console/learners/${id}`, staff),
          params: { userId: id },
        }),
      ),
    );
    expect(page.status).toBe(200);
    expect(page.data.tracks.length).toBeGreaterThanOrEqual(2);
  });

  it("gives a learner and a school owner nothing", async () => {
    for (const email of ["amina@learner.test", "owner@heltz.test"]) {
      const cookie = await signInCookies(email);
      const list = await run(async () =>
        learnersLoader(
          await consoleArgs({
            request: getRequest("/console/learners", cookie),
          }),
        ),
      );
      expect(list.data, email).toEqual({ gated: true });
      const insights = await run(async () =>
        insightsLoader(
          await consoleArgs({
            request: getRequest("/console/insights", cookie),
          }),
        ),
      );
      expect(insights.data, email).toEqual({ gated: true });
    }
  });
});
