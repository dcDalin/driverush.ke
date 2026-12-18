/**
 * The four demo schools, made the way they are for real and signed in as
 * the person who would do each step, so every function's own guard runs:
 * the fixture's su creates the school with an owner's email, the owner adds
 * branches and admins. Each owner and admin is invited and says yes
 * themselves (owner, 2026-11-30), signing up first if they had no account.
 */
import { DEMO_SCHOOLS, type SchoolSpec } from "../data/schools";
import { account, note } from "../ledger";
import {
  acceptInvite,
  declineInvite,
  must,
  mustValue,
  serviceClient,
  signInAs,
} from "../local";

export type SeededSchool = {
  spec: SchoolSpec;
  id: string;
  branches: Map<string, string>;
  /** Who adds learners at each branch: its first signed-up admin, else the owner. */
  actorFor: Map<string, string>;
  /** The code its learners pay through (school_payment_settings). */
  passCode: string;
};

/** HELTZ-style codes: the slug in capitals, padded to the 3-letter minimum. */
export function passCodeFor(slug: string) {
  const code = slug.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length >= 3 ? code.slice(0, 12) : `${code}DS`;
}

async function seedSchool(spec: SchoolSpec): Promise<SeededSchool> {
  const su = await signInAs("su@driverush.test");
  if (spec.owner.joins === "before")
    await account(spec.owner.email, spec.owner.name);
  const id = mustValue(
    `admin_create_school ${spec.slug}`,
    await su.rpc("admin_create_school", {
      p_name: spec.name,
      p_slug: spec.slug,
      p_owner_email: spec.owner.email,
      // Its first deal with DriveRush (owner, 2026-12-03).
      p_percent: spec.deal.percent,
    }),
  );
  if (spec.owner.joins === "after")
    await account(spec.owner.email, spec.owner.name);
  await acceptInvite(spec.owner.email, id);
  note({
    email: spec.owner.email,
    who: "school owner",
    where: spec.slug,
    state:
      spec.owner.joins === "after"
        ? "all branches (signed up, then accepted)"
        : "all branches (accepted)",
  });

  const owner = await signInAs(spec.owner.email);
  const branches = new Map<string, string>();
  for (const branch of spec.branches) {
    const branchId = mustValue(
      `school_create_branch ${spec.slug}/${branch.name}`,
      await owner.rpc("school_create_branch", {
        p_school_id: id,
        p_name: branch.name,
        p_town: branch.town,
      }),
    );
    branches.set(branch.name, branchId);
  }

  const actorFor = new Map<string, string>();
  for (const admin of spec.admins) {
    if (admin.joins === "before") await account(admin.email, admin.name);
    const branchIds = admin.branches.map((name) => {
      const branchId = branches.get(name);
      if (!branchId) throw new Error(`${spec.slug} has no branch ${name}`);
      return branchId;
    });
    must(
      `school_add_admin ${admin.email}`,
      await owner.rpc("school_add_admin", {
        p_school_id: id,
        p_email: admin.email,
        p_branch_ids: branchIds,
      }),
    );
    if (admin.joins === "after") await account(admin.email, admin.name);
    if (admin.joins === "declines") await declineInvite(admin.email, id);
    const accepted = ["before", "after"].includes(admin.joins);
    if (accepted) await acceptInvite(admin.email, id);
    if (accepted) {
      for (const name of admin.branches)
        if (!actorFor.has(name)) actorFor.set(name, admin.email);
    }
    note({
      email: admin.email,
      who: "branch admin",
      where: admin.branches.map((b) => `${spec.slug}/${b}`).join(", "),
      state: {
        never: "invited, no account",
        waiting: "invited, not answered yet",
        declines: "said no",
        after: "signed up, then accepted",
        before: "accepted",
      }[admin.joins],
    });
  }
  for (const name of branches.keys())
    if (!actorFor.has(name)) actorFor.set(name, spec.owner.email);

  // Payments on, as staff do it after making the school's Paystack
  // subaccount (made-up codes: Paystack test mode needs real ones).
  const passCode = passCodeFor(spec.slug);
  must(
    `admin_set_school_payments ${spec.slug}`,
    await su.rpc("admin_set_school_payments", {
      p_school_id: id,
      p_code: passCode,
      p_subaccount_code: `ACCT_demo_${spec.slug}`,
      p_bank_label: "Demo Bank ••0000",
      p_account_name: spec.name,
      p_is_active: true,
    }),
  );

  // The owner accepts the first deal: until then a school takes no new
  // students (owner, 2026-12-11), and the learners come next.
  await acceptLatestDeal(await signInAs(spec.owner.email), id, spec.slug);

  return { spec, id, branches, actorFor, passCode };
}

/** The owner accepts the school's newest deal (`school_acknowledge_deal`). */
export async function acceptLatestDeal(
  owner: Awaited<ReturnType<typeof signInAs>>,
  schoolId: string,
  slug: string,
) {
  const { data: deal } = await serviceClient()
    .from("school_deals")
    .select("id")
    .eq("school_id", schoolId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!deal) return;
  must(
    `school_acknowledge_deal ${slug}`,
    await owner.rpc("school_acknowledge_deal", { p_deal_id: deal.id }),
  );
}

/**
 * The school's deal after its first, once its learners are in (owner,
 * 2026-12-03): one changed by staff (a second deal, the history), accepted
 * by the owner or not yet (the school then takes no new students).
 */
export async function seedDealChanges(schools: Map<string, SeededSchool>) {
  for (const { spec, id } of schools.values()) await seedDeal(spec, id);
}

async function seedDeal(spec: SchoolSpec, schoolId: string) {
  const su = await signInAs("su@driverush.test");
  if (spec.deal.changedTo) {
    must(
      `admin_set_school_deal ${spec.slug}`,
      await su.rpc("admin_set_school_deal", {
        p_school_id: schoolId,
        p_percent: spec.deal.changedTo.percent,
        p_note: spec.deal.changedTo.note,
      }),
    );
  }
  if (spec.deal.changedTo && spec.deal.acknowledged !== false) {
    await acceptLatestDeal(
      await signInAs(spec.owner.email),
      schoolId,
      spec.slug,
    );
  }
  note({
    email: spec.owner.email,
    who: "school owner",
    where: spec.slug,
    state: `deal: DriveRush keeps ${spec.deal.changedTo?.percent ?? spec.deal.percent}%${spec.deal.changedTo ? ` (was ${spec.deal.percent}%)` : ""}${spec.deal.changedTo && spec.deal.acknowledged === false ? ", the new one not accepted yet (no new students)" : ", accepted"}`,
  });
}

export async function seedSchools() {
  const schools = new Map<string, SeededSchool>();
  for (const spec of DEMO_SCHOOLS)
    schools.set(spec.slug, await seedSchool(spec));
  await seedBankWaiting(schools);
  return schools;
}

/**
 * One school's owner has sent a new bank, waiting for DriveRush: the console
 * shows "1 bank waiting for a check" and the owner's dashboard says so. Its
 * old bank keeps being paid. Recorded the way the server records it (service
 * role, after its owner check; a made-up subaccount, Paystack is not called).
 */
async function seedBankWaiting(schools: Map<string, SeededSchool>) {
  const school = schools.get("petanns");
  if (!school) return;
  const { data: owner } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", school.spec.owner.email)
    .maybeSingle();
  if (!owner) return;
  // A demo school has been paid into its bank for months: a live bank stays
  // 30 days before a new one is sent (owner, 2026-12-19; bank_rules.sql).
  must(
    "bank live since petanns",
    await serviceClient()
      .from("school_payment_settings")
      .update({
        bank_live_since: new Date(Date.now() - 90 * 86_400_000).toISOString(),
      })
      .eq("school_id", school.id),
  );
  must(
    "school_request_bank petanns",
    await serviceClient().rpc("school_request_bank", {
      p_school_id: school.id,
      p_actor: owner.id,
      p_subaccount_code: "ACCT_demo_petanns_new",
      p_bank_label: "KCB Bank ••5521",
      p_account_name: school.spec.name,
    }),
  );
  note({
    email: school.spec.owner.email,
    who: "school owner",
    where: "petanns",
    state: "sent a new bank (KCB ••5521): waiting for staff",
  });
}
