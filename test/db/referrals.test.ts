/**
 * Learner invites end to end through the real API (owner, 2026-12-03):
 * a new account records its friend's code with its own session, the
 * friend's payment settles the way the webhook does (`settle_payment`,
 * service role) and earns the inviter 7 days, through a school's pass as
 * well as an own one, extending a running pass; a refund takes the days
 * back. The app's constants match the database's (parity). Needs the local
 * stack (`npm run db:reset`).
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { claimReferral, getMyReferrals } from "~/database/referrals/referrals";
import {
  CLAIM_HOURS,
  INVITE_ALPHABET,
  normaliseInviteCode,
  REWARD_DAYS,
} from "~/lib/invites/code";

import {
  makeAccount,
  payOwnPass,
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
} from "./helpers";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  { max: 1, onnotice: () => {} },
);

afterAll(() => sql.end());

const DAY = 86_400_000;

async function codeOf(id: string) {
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("invite_code")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data.invite_code;
}

async function ownTrackEnd(userId: string) {
  const [row] = await sql<{ ends: Date | null }[]>`
    select private.track_pass_ends_at(private.ensure_own_track(${userId})) as ends`;
  return row?.ends ?? null;
}

describe("the app's rules are the database's", () => {
  it("has the same alphabet, reward days and claim window", async () => {
    const [row] = await sql<
      { alphabet: string; days: number; hours: number }[]
    >`
      select private.invite_code_alphabet() as alphabet,
             private.referral_reward_days() as days,
             extract(epoch from private.referral_claim_window())::int / 3600 as hours`;
    expect(row).toEqual({
      alphabet: INVITE_ALPHABET,
      days: REWARD_DAYS,
      hours: CLAIM_HOURS,
    });
  });

  it("gives every new account a code the app reads as one", async () => {
    const me = await makeAccount("ref-code");
    expect(normaliseInviteCode(await codeOf(me.id))).toBe(await codeOf(me.id));
  });
});

describe("a friend's pass earns the inviter 7 days", () => {
  it("records the friend, then rewards their school pass", async () => {
    const inviter = await makeAccount("ref-inviter");
    const friend = await makeAccount("ref-friend");
    const code = await codeOf(inviter.id);

    const claimed = await claimReferral(friend.client, code.toLowerCase());
    expect(claimed.status).toBe("claimed");
    const before = await getMyReferrals(inviter.client);
    expect(before).toMatchObject({ joined: 1, paid: 0, daysEarned: 0 });
    expect(before.friends[0]?.paidAt).toBeNull();

    // Through Heltz, as a learner joins a school (the real settle path).
    await payThroughSchool(
      friend.id,
      await schoolIdBySlug("heltz"),
      await seededBranchId("heltz", "Nairobi CBD"),
    );
    const after = await getMyReferrals(inviter.client);
    expect(after).toMatchObject({
      joined: 1,
      paid: 1,
      daysEarned: REWARD_DAYS,
    });
    expect(after.friends[0]?.paidAt).not.toBeNull();
    expect(JSON.stringify(after)).not.toContain("@");

    const { data: ent } = await inviter.client.rpc("my_entitlement");
    expect(ent?.[0]?.full_access).toBe(true);
    const end = await ownTrackEnd(inviter.id);
    expect(end!.getTime() - Date.now()).toBeGreaterThan(6.9 * DAY);
    expect(end!.getTime() - Date.now()).toBeLessThan(7.1 * DAY);

    const { data: told } = await inviter.client.rpc("my_notifications", {});
    expect(
      (told ?? []).some(
        (n: { kind: string }) => n.kind === "referral_rewarded",
      ),
    ).toBe(true);
  });

  it("extends a running pass, and a refund takes the days back", async () => {
    const inviter = await makeAccount("ref-runner");
    await payOwnPass(inviter.id);
    const passEnd = (await ownTrackEnd(inviter.id))!.getTime();
    const friend = await makeAccount("ref-runner-friend");
    expect(
      (await claimReferral(friend.client, await codeOf(inviter.id))).status,
    ).toBe("claimed");

    const reference = await payOwnPass(friend.id);
    expect((await ownTrackEnd(inviter.id))!.getTime()).toBe(
      passEnd + REWARD_DAYS * DAY,
    );

    const refunded = await serviceClient().rpc("refund_payment", {
      p_reference: reference,
      p_raw: {},
    });
    expect(refunded.error).toBeNull();
    expect((await ownTrackEnd(inviter.id))!.getTime()).toBe(passEnd);
    expect(await getMyReferrals(inviter.client)).toMatchObject({
      paid: 0,
      daysEarned: 0,
    });
  });

  it("gives nothing for a pass bought at an offer price", async () => {
    const inviter = await makeAccount("ref-offer");
    const friend = await makeAccount("ref-offer-friend");
    expect(
      (await claimReferral(friend.client, await codeOf(inviter.id))).status,
    ).toBe("claimed");

    // The KES 10 launch month: an offer that has already ended, so no other
    // test pays at it.
    const [offer] = await sql<{ id: string; plan_id: string }[]>`
      insert into public.price_offers (plan_id, price_kes, label, starts_at, ends_at)
      select p.id, 10, 'Test launch', now() - interval '2 days', now() - interval '1 day'
        from public.plans as p where p.code = 'learner_pass'
      returning id, plan_id`;
    const reference = `dr_${crypto.randomUUID().replaceAll("-", "")}`;
    const service = serviceClient();
    const inserted = await service.from("payments").insert({
      payer_user_id: friend.id,
      plan_id: offer!.plan_id,
      amount_kes: 10,
      list_price_kes: 1200,
      price_offer_id: offer!.id,
      driverush_share_kes: 10,
      school_share_kes: 0,
      provider: "paystack",
      provider_ref: reference,
    });
    expect(inserted.error).toBeNull();
    const settled = await service.rpc("settle_payment", {
      p_reference: reference,
      p_amount_kes: 10,
      p_fee_kes: 1,
      p_raw: {},
    });
    expect(settled.error).toBeNull();

    expect(await getMyReferrals(inviter.client)).toMatchObject({
      daysEarned: 0,
    });
    expect(await ownTrackEnd(inviter.id)).toBeNull();
  });

  it("refuses an old account, one's own link and a second inviter", async () => {
    const inviter = await makeAccount("ref-own");
    const code = await codeOf(inviter.id);
    expect(await claimReferral(inviter.client, code)).toMatchObject({
      status: "refused",
      reason: "invite_self",
    });

    const old = await makeAccount("ref-old");
    await sql`update auth.users set created_at = now() - interval '2 days' where id = ${old.id}`;
    expect(await claimReferral(old.client, code)).toMatchObject({
      status: "refused",
      reason: "invite_too_late",
    });

    const other = await makeAccount("ref-other");
    const friend = await makeAccount("ref-twice");
    expect((await claimReferral(friend.client, code)).status).toBe("claimed");
    expect(
      await claimReferral(friend.client, await codeOf(other.id)),
    ).toMatchObject({ status: "refused", reason: "invite_already" });
    expect(await claimReferral(friend.client, "ZZZZ2222")).toMatchObject({
      status: "refused",
      reason: "invite_unknown",
    });
  });

  it("never lets a learner write who invited them, nor read others' rewards", async () => {
    const inviter = await makeAccount("ref-rls");
    const sneaky = await signInWithPassword(
      (await makeAccount("ref-sneaky")).email,
    );
    const { data: me } = await sneaky.auth.getUser();
    const wrote = await sneaky
      .from("profiles")
      .update({ referred_by: inviter.id } as never)
      .eq("id", me.user!.id);
    expect(wrote.error).not.toBeNull();
    const { data: rewards } = await sneaky
      .from("referral_rewards")
      .select("id");
    expect(rewards).toEqual([]);
  });
});
