/**
 * The app/database functions against the real local stack, each called as a
 * real signed-in person: what every role reads, what it may change, and the
 * plain sentence a refused change comes back with. Seeded people (see
 * supabase/seeds/local_demo.sql) are only read; anything a test changes is
 * made fresh for it.
 */
import { describe, expect, it } from "vitest";

import * as consoleDb from "~/database/console/mutations";
import {
  getConsoleSchool,
  listConsoleSchools,
  listStaff,
} from "~/database/console/queries";
import { getMyEntitlement } from "~/database/entitlement/get-my-entitlement";
import {
  acceptSchoolInvite,
  declineSchoolInvite,
  listMySchoolInvites,
} from "~/database/learner/school-invites";
import { listMyProgress, upsertMyProgress } from "~/database/progress/progress";
import { getSchoolDashboard } from "~/database/schools/dashboard";
import * as schools from "~/database/schools/mutations";
import { listMyMemberInvites, listMySchools } from "~/database/schools/queries";

import {
  anonClient,
  makeAccount,
  onboard,
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
  uniqueEmail,
} from "./helpers";

async function userId(email: string) {
  const { data } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  return data!.id;
}

/** The account's own track (made with the account). */
async function ownTrack(
  client: Awaited<ReturnType<typeof makeAccount>>["client"],
) {
  const { data } = await client.rpc("my_entitlement");
  return data![0]!.own_track_id;
}

describe("progress", () => {
  it("saves and reads back the learner's own stores", async () => {
    const me = await makeAccount("progress");
    const own = await ownTrack(me.client);
    const saved = await upsertMyProgress(me.client, me.id, [
      {
        store: "streak",
        trackId: own,
        data: { json: { days: 2 } },
        version: 1,
      },
      {
        store: "board",
        trackId: own,
        data: { json: { state: { learned: ["a"] } } },
        version: 1,
      },
    ]);
    expect(saved.error).toBeNull();
    const rows = await listMyProgress(me.client);
    expect(rows.map((r) => r.store).sort()).toEqual(["board", "streak"]);
  });

  it("never writes or reads another learner's rows", async () => {
    const me = await makeAccount("progress-a");
    const other = await makeAccount("progress-b");
    const theirs = await ownTrack(other.client);
    await upsertMyProgress(other.client, other.id, [
      {
        store: "streak",
        trackId: theirs,
        data: { json: { days: 9 } },
        version: 1,
      },
    ]);
    const refused = await upsertMyProgress(me.client, other.id, [
      {
        store: "streak",
        trackId: theirs,
        data: { json: { days: 0 } },
        version: 1,
      },
    ]);
    expect(refused.error).toBe("You cannot do that here.");
    expect(await listMyProgress(me.client)).toEqual([]);
  });
});

describe("entitlement", () => {
  it("knows school, paid and free learners", async () => {
    const amina = await getMyEntitlement(
      await signInWithPassword("amina@learner.test"),
    );
    // Amina paid KES 700 through Heltz (the seed settles it as the webhook would).
    expect(amina).toMatchObject({
      tier: "school",
      school_slug: "heltz",
      full_access: true,
    });
    const dan = await getMyEntitlement(
      await signInWithPassword("dan@learner.test"),
    );
    expect(dan).toMatchObject({
      tier: "paid",
      school_slug: null,
      full_access: true,
    });
    const esther = await getMyEntitlement(
      await signInWithPassword("esther@learner.test"),
    );
    expect(esther).toMatchObject({
      tier: "free",
      school_id: null,
      full_access: false,
    });
    const brian = await getMyEntitlement(
      await signInWithPassword("brian@learner.test"),
    );
    // Invited by Heltz, not paid: free, the invite waiting (pay to join).
    expect(brian).toMatchObject({
      tier: "free",
      full_access: false,
      pending_invites: 1,
    });
  });
});

describe("school invites", () => {
  it("lets a learner say no to one school and join another by paying", async () => {
    const email = uniqueEmail("chooser");
    const heltzOwner = await signInWithPassword("owner@heltz.test");
    const topgearOwner = await signInWithPassword("owner@topgear.test");
    expect(
      (
        await schools.addStudent(
          heltzOwner,
          await seededBranchId("heltz", "Nairobi CBD"),
          email,
        )
      ).error,
    ).toBeNull();
    expect(
      (
        await schools.addStudent(
          topgearOwner,
          await seededBranchId("topgear", "Thika Road"),
          email,
        )
      ).error,
    ).toBeNull();

    const made = await serviceClient().auth.admin.createUser({
      email,
      password: "driverush-local-1",
      email_confirm: true,
    });
    await onboard(made.data.user!.id, "invited");
    const learner = await signInWithPassword(email);
    const invites = await listMySchoolInvites(learner);
    expect(invites.map((i) => i.school).sort()).toEqual([
      "Heltz Driving Academy",
      "Top Gear Driving School",
    ]);

    expect(
      (await declineSchoolInvite(learner, invites[0]!.id)).error,
    ).toBeNull();
    expect(await listMySchoolInvites(learner)).toHaveLength(1);
    expect((await acceptSchoolInvite(learner, invites[1]!.id)).error).toBe(
      "Join this school by getting your pass through it, from the Join button.",
    );
    const { data: me } = await learner.auth.getUser();
    await payThroughSchool(
      me.user!.id,
      await schoolIdBySlug("topgear"),
      await seededBranchId("topgear", "Thika Road"),
      600,
    );
    expect(await getMyEntitlement(learner)).toMatchObject({
      tier: "school",
      school_slug: "topgear",
    });
    expect(await listMySchoolInvites(learner)).toHaveLength(0);
  });
});

describe("school dashboard", () => {
  it("shows the owner and a branch admin every branch, the admin's own as their default", async () => {
    const schoolId = await schoolIdBySlug("heltz");
    const westlands = await seededBranchId("heltz", "Westlands");

    const owner = await getSchoolDashboard(
      await signInWithPassword("owner@heltz.test"),
      {
        schoolId,
        userId: await userId("owner@heltz.test"),
        role: "user",
      },
    );
    expect(owner?.role).toBe("owner");
    // Every branch of the school (two in the fixture, its real ones in the
    // full demo seed).
    const { count: branches } = await serviceClient()
      .from("school_branches")
      .select("id", { count: "exact", head: true })
      .eq("school_id", schoolId);
    expect(owner?.branches).toHaveLength(branches ?? -1);
    expect(branches).toBeGreaterThanOrEqual(2);
    expect(owner?.team.map((m) => m.role).sort()).toEqual([
      "admin",
      "admin",
      "owner",
    ]);

    const admin = await getSchoolDashboard(
      await signInWithPassword("westlands.admin@heltz.test"),
      {
        schoolId,
        userId: await userId("westlands.admin@heltz.test"),
        role: "user",
      },
    );
    expect(admin?.canManage).toBe(false);
    // An admin runs every branch (owner, 2026-11-30); theirs is the default.
    expect(admin?.myBranchIds.sort()).toEqual(
      owner?.branches.map((b) => b.id).sort(),
    );
    expect(admin?.assignedBranchIds).toEqual([westlands]);
    expect(admin?.defaultBranchId).toBe(westlands);
    expect(admin?.students.length).toBe(owner?.students.length);
    expect(
      new Set(admin?.students.map((s) => s.branchId)).size,
    ).toBeGreaterThan(1);
    expect(admin?.invites).toEqual([]);
    expect(owner?.assignedBranchIds).toEqual([]);
  });

  it("is null for someone with no place in the school", async () => {
    const dashboard = await getSchoolDashboard(
      await signInWithPassword("owner@topgear.test"),
      {
        schoolId: await schoolIdBySlug("heltz"),
        userId: await userId("owner@topgear.test"),
        role: "user",
      },
    );
    expect(dashboard).toBeNull();
  });

  it("lists the schools a person works for, and the invites waiting for them", async () => {
    const cbd = await signInWithPassword("cbd.admin@heltz.test");
    const mine = await listMySchools(cbd);
    expect(mine.map((s) => [s.name, s.role])).toEqual([
      ["Heltz Driving Academy", "admin"],
    ]);
    // Top Gear has invited them too; they are not in it until they say yes.
    const invites = await listMyMemberInvites(cbd);
    expect(invites.map((i) => [i.schoolName, i.role])).toEqual([
      ["Top Gear Driving School", "admin"],
    ]);
  });
});

describe("school changes", () => {
  it("lets a branch admin add a student to any branch of their school, never another school's", async () => {
    const admin = await signInWithPassword("westlands.admin@heltz.test");
    const own = await schools.addStudent(
      admin,
      await seededBranchId("heltz", "Westlands"),
      uniqueEmail("w"),
    );
    expect(own.error).toBeNull();
    expect(typeof own.data).toBe("string");
    const other = await schools.addStudent(
      admin,
      await seededBranchId("heltz", "Nairobi CBD"),
      uniqueEmail("c"),
    );
    expect(other.error).toBeNull();
    const refused = await schools.addStudent(
      admin,
      await seededBranchId("topgear", "Thika Road"),
      uniqueEmail("t"),
    );
    expect(refused.error).toBe("You cannot do that here.");
  });

  it("refuses another school's branch for an admin, and a second branch of the same name", async () => {
    const owner = await signInWithPassword("owner@heltz.test");
    const heltz = await schoolIdBySlug("heltz");
    const wrong = await schools.addAdmin(owner, heltz, uniqueEmail("admin"), [
      await seededBranchId("topgear", "Thika Road"),
    ]);
    expect(wrong.error).toBe("Pick at least one branch of this school.");
    const duplicate = await schools.createBranch(
      owner,
      heltz,
      "Westlands",
      "Nairobi",
    );
    expect(duplicate.error).toBe("That already exists.");
  });
});

describe("console", () => {
  const allSchools = {
    search: "",
    status: "any",
    livery: "any",
    sponsoring: "any",
    page: 1,
  } as const;

  it("shows a su the staff list and an admin only their own role", async () => {
    const staff = await listStaff(
      await signInWithPassword("su@driverush.test"),
    );
    // Other tests grant roles to fresh accounts, so check the seeded staff are there.
    expect(staff.map((s) => s.email)).toEqual(
      expect.arrayContaining(["admin@driverush.test", "su@driverush.test"]),
    );
    // A staff admin reads only their own role (row level security).
    const own = await listStaff(
      await signInWithPassword("admin@driverush.test"),
    );
    expect(own.map((s) => s.email)).toEqual(["admin@driverush.test"]);
  });

  it("pages and searches schools for staff", async () => {
    const admin = await signInWithPassword("admin@driverush.test");
    const found = await listConsoleSchools(admin, {
      ...allSchools,
      search: "heltz",
    });
    expect(found.schools.map((s) => s.slug)).toEqual(["heltz"]);
    expect(found.schools[0]?.owner_email).toBe("owner@heltz.test");
    expect(found.total).toBe(1);
    const all = await listConsoleSchools(admin, allSchools);
    expect(all.total).toBeGreaterThanOrEqual(2);
    expect(all.pages).toBe(Math.max(1, Math.ceil(all.total / 20)));
  });

  it("sets a school up without an owner, then hands it over", async () => {
    const admin = await signInWithPassword("admin@driverush.test");
    const slug = `setup-${crypto.randomUUID().slice(0, 6)}`;
    const made = await consoleDb.createSchool(admin, {
      name: "Set Up First",
      slug,
      ownerEmail: "",
    });
    expect(made.error).toBeNull();
    const before = await getConsoleSchool(admin, made.data!);
    expect(before?.school.status).toBe("setup");
    expect(before?.ownerEmail).toBeNull();
    const handed = await consoleDb.handOverSchool(
      admin,
      made.data!,
      `${slug}@vitest.test`,
    );
    expect(handed.data).toBe("invited");
    const after = await getConsoleSchool(admin, made.data!);
    expect(after?.school.status).toBe("active");
    expect(after?.invitedOwnerEmail).toBe(`${slug}@vitest.test`);
  });

  it("lets staff create a school and refuses a learner", async () => {
    const slug = `db-${crypto.randomUUID().slice(0, 6)}`;
    const school = {
      name: "Data Layer School",
      slug,
      ownerEmail: `${slug}@vitest.test`,
    };
    const learner = await consoleDb.createSchool(
      await signInWithPassword("esther@learner.test"),
      school,
    );
    expect(learner.error).toBe("You cannot do that here.");
    const staff = await consoleDb.createSchool(
      await signInWithPassword("admin@driverush.test"),
      school,
    );
    expect(staff.error).toBeNull();
    const again = await consoleDb.createSchool(
      await signInWithPassword("admin@driverush.test"),
      school,
    );
    expect(again.error).toBe("That already exists.");
  });

  it("only lets a su grant roles", async () => {
    const target = await makeAccount("role");
    const byAdmin = await consoleDb.grantPlatformRole(
      await signInWithPassword("admin@driverush.test"),
      target.id,
      "driverush_admin",
    );
    expect(byAdmin.error).toBe("You cannot do that here.");
    const bySu = await consoleDb.grantPlatformRole(
      await signInWithPassword("su@driverush.test"),
      target.id,
      "driverush_admin",
    );
    expect(bySu.error).toBeNull();
  });
});

describe("row level security through the API", () => {
  it("shows a guest only active plans and nothing else", async () => {
    const guest = anonClient();
    const plans = (await guest.from("plans").select("code").order("code")).data;
    expect(plans?.map((p) => p.code)).toEqual([
      "learner_extension",
      "learner_pass",
      "school_pass",
    ]);
    expect(
      (await guest.from("school_payment_settings").select("code")).error?.code,
    ).toBe("42501");
    for (const table of [
      "schools",
      "profiles",
      "school_student_links",
      "learner_progress",
    ] as const) {
      expect((await guest.from(table).select("*")).error?.code, table).toBe(
        "42501",
      );
    }
  });

  it("shows a learner no school's team or invites", async () => {
    const learner = await signInWithPassword("esther@learner.test");
    expect((await learner.from("school_members").select("id")).data).toEqual(
      [],
    );
    expect(
      (await learner.from("school_member_invites").select("id")).data,
    ).toEqual([]);
    expect(
      (await learner.from("school_payment_settings").select("code")).data,
    ).toEqual([]);
  });
});
