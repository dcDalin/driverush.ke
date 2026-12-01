/**
 * `/school` through its route (owner, 2026-11-30): people run more than one
 * school and join each only on their own yes. Invitations come first, with
 * Accept and Decline; no one answers another person's invite; someone with
 * several schools goes back to the one they opened last.
 * Needs the local stack with the fixture (`npm run db:reset`): Top Gear has
 * invited Heltz's CBD admin.
 */
import { describe, expect, it } from "vitest";

import { action, loader } from "~/routes/school-home";

import { schoolIdBySlug, serviceClient } from "../db/helpers";
import {
  getRequest,
  makeAccount,
  postRequest,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

const load = (cookie: string, path = "/school") =>
  run(() =>
    loader(
      routeArgs({
        request: getRequest(path, cookie),
        params: {},
      }),
    ),
  );
const answer = (cookie: string, intent: string, inviteId: string) =>
  run(() =>
    action(
      routeArgs({
        request: postRequest("/school", { intent, inviteId }, cookie),
        params: {},
      }),
    ),
  );

describe("/school", () => {
  it("shows a waiting invitation first, and the schools they run", async () => {
    const cbd = await signInCookies("cbd.admin@heltz.test");
    const res = await load(cbd);
    expect(res.status).toBe(200);
    expect(
      res.data.invites.map((i: { schoolName: string }) => i.schoolName),
    ).toEqual(["Top Gear Driving School"]);
    expect(res.data.schools.map((s: { name: string }) => s.name)).toEqual([
      "Heltz Driving Academy",
    ]);
  });

  it("refuses an answer to someone else's invite", async () => {
    const { data: invite } = await serviceClient()
      .from("school_member_invites")
      .select("id")
      .eq("email", "cbd.admin@heltz.test")
      .eq("status", "pending")
      .single();
    const stranger = await signInCookies("westlands.admin@heltz.test");
    const res = await answer(stranger, "accept", invite!.id);
    expect(res.data.ok).toBe(false);
    const { data: still } = await serviceClient()
      .from("school_member_invites")
      .select("status")
      .eq("id", invite!.id)
      .single();
    expect(still!.status).toBe("pending");
  });

  it("accepting lands them in the school; then /school returns them to the last one", async () => {
    const topgear = await schoolIdBySlug("topgear");
    const heltz = await schoolIdBySlug("heltz");
    const person = await makeAccount("two-schools");
    // Top Gear invites them (an account already: still an invite).
    const { error } = await (
      await import("../db/helpers")
    )
      .serviceClient()
      .from("school_member_invites")
      .insert({
        school_id: topgear,
        email: person.email,
        role: "admin",
        branch_ids: [],
      });
    expect(error).toBeNull();
    const cookie = await signInCookies(person.email);
    const { data: invite } = await serviceClient()
      .from("school_member_invites")
      .select("id")
      .eq("email", person.email)
      .single();
    const accepted = await answer(cookie, "accept", invite!.id);
    expect(accepted.status).toBe(302);
    expect(accepted.headers.get("location")).toBe(`/school/${topgear}`);

    // One school, nothing to answer: straight there.
    const again = await load(cookie);
    expect(again.status).toBe(302);
    expect(again.headers.get("location")).toBe(`/school/${topgear}`);

    // Several: to the one in the cookie, never one they do not run.
    const cbd = await signInCookies("cbd.admin@heltz.test");
    const withCookie = await load(`${cbd}; dr_school=${heltz}`);
    // CBD still has Top Gear's invite waiting, so the list shows.
    expect(withCookie.status).toBe(200);
    const notTheirs = await load(`${cookie}; dr_school=${heltz}`);
    expect(notTheirs.headers.get("location")).toBe(`/school/${topgear}`);
  });

  it("declining tells the school, and the invite is gone from the list", async () => {
    const person = await makeAccount("says-no");
    const topgear = await schoolIdBySlug("topgear");
    await serviceClient().from("school_member_invites").insert({
      school_id: topgear,
      email: person.email,
      role: "admin",
      branch_ids: [],
    });
    const cookie = await signInCookies(person.email);
    const { data: invite } = await serviceClient()
      .from("school_member_invites")
      .select("id")
      .eq("email", person.email)
      .single();
    const declined = await answer(cookie, "decline", invite!.id);
    expect(declined.data.ok).toBe(true);
    const { data: row } = await serviceClient()
      .from("school_member_invites")
      .select("status")
      .eq("id", invite!.id)
      .single();
    expect(row!.status).toBe("declined");
    const after = await load(cookie, "/school?all");
    expect(after.data.invites).toEqual([]);
  });
});
