/**
 * The Invites page (owner, 2026-12-01): every invite a school sent and where
 * it stands, through its route. The owner sees students' and the team's,
 * an admin the students' only, another school's owner nothing. A new
 * invite waits 7 days; one past its days says expired. Needs the local
 * stack with the fixture (`npm run db:reset`).
 */
import { beforeAll, describe, expect, it } from "vitest";

import type { InviteRow } from "~/database/schools/invites";
import { addStudent } from "~/database/schools/mutations";
import { loader } from "~/routes/school/invites";

import {
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
} from "../db/helpers";
import { getRequest, routeArgs, run, signInCookies } from "./harness";

let heltz = "";
let topgear = "";
const waiting = `inv-wait-${crypto.randomUUID().slice(0, 8)}@routes.test`;
const lapsed = `inv-late-${crypto.randomUUID().slice(0, 8)}@routes.test`;

beforeAll(async () => {
  heltz = await schoolIdBySlug("heltz");
  topgear = await schoolIdBySlug("topgear");
  const admin = await signInWithPassword("cbd.admin@heltz.test");
  const branch = await seededBranchId("heltz", "Nairobi CBD");
  expect((await addStudent(admin, branch, waiting)).error).toBeNull();
  expect((await addStudent(admin, branch, lapsed)).error).toBeNull();
  await serviceClient()
    .from("school_student_links")
    .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("email", lapsed);
});

/** The page, with its streamed list merged in (as drawn). */
const load = async (who: string, schoolId: string, search = "") => {
  const res = await run(() =>
    loader(
      routeArgs({
        request: getRequest(`/school/${schoolId}/invites${search}`, who),
        params: { schoolId },
      }),
    ),
  );
  if (!res.data) return res;
  const read = await res.data.list;
  if (!read.ok) throw read.error;
  const { list: _streamed, ...frame } = res.data;
  return { ...res, data: { ...frame, ...read.value } };
};

const find = (rows: InviteRow[], email: string) =>
  rows.find((r) => r.email === email);

describe("a school's invites", () => {
  it("shows the owner each invite's status, and when a waiting one closes", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const res = await load(owner, heltz, "?vq=inv-");
    expect(res.status).toBe(200);
    const open = find(res.data.invites, waiting);
    expect(open).toMatchObject({ kind: "student", status: "waiting" });
    const days = (Date.parse(open!.expires_at) - Date.now()) / 864e5;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
    expect(find(res.data.invites, lapsed)?.status).toBe("expired");
    expect(open?.invited_by_name).toBe("Heltz CBD Admin");
  });

  it("filters by status, with counts for each", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const res = await load(owner, heltz, "?vstatus=expired&vq=inv-");
    expect(
      res.data.invites.every((r: InviteRow) => r.status === "expired"),
    ).toBe(true);
    expect(res.data.counts.expired).toBeGreaterThanOrEqual(1);
    expect(res.data.counts.accepted).toBeGreaterThanOrEqual(1);
  });

  it("lists the team's invites for the owner, not for an admin", async () => {
    const topgearOwner = await signInCookies("owner@topgear.test");
    const team = await load(topgearOwner, topgear, "?vkind=team");
    expect(find(team.data.invites, "cbd.admin@heltz.test")).toMatchObject({
      kind: "admin",
      status: "waiting",
    });
    const admin = await signInCookies("westlands.admin@heltz.test");
    const adminView = await load(admin, heltz, "?vkind=team");
    expect(adminView.data.invites).toEqual([]);
  });

  it("leaves out learners who joined on their own: there was no invite", async () => {
    const topgearOwner = await signInCookies("owner@topgear.test");
    const res = await load(topgearOwner, topgear);
    expect(find(res.data.invites, "fatma@learner.test")).toBeUndefined();
  });

  it("shows another school's owner nothing", async () => {
    const other = await signInCookies("owner@topgear.test");
    const res = await load(other, heltz);
    expect(res.data).toBeNull();
  });
});
