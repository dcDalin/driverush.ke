/**
 * Clients and accounts for the db tests. Accounts sign in the way the app
 * will: a password, or an emailed 6-digit code (generated through the admin
 * API, so no mail is read). Seeded accounts come from supabase/seeds/local_demo.sql.
 */
import { createHmac, randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { inject } from "vitest";

import type { Database } from "~/database/types";

import { completeTwoStep } from "../support/two-step";

export const SEED_PASSWORD = "driverush-local-1";

export type Client = SupabaseClient<Database>;

export function local() {
  return inject("supabase");
}

export function anonClient(): Client {
  const { url, publishableKey } = local();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function serviceClient(): Client {
  const { url, serviceRoleKey } = local();
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A fresh address no seed or earlier run has used. */
export function uniqueEmail(label: string) {
  return `${label}-${randomUUID().slice(0, 8)}@vitest.test`;
}

export async function signInWithPassword(
  email: string,
  password = SEED_PASSWORD,
) {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  // Staff give their authenticator code too (two-step sign-in).
  await completeTwoStep(client);
  return client;
}

/**
 * Signs in (or up) with an emailed one-time code, as the app's code sign-in
 * does. The code comes from the admin API instead of the mailbox.
 */
export async function signInWithEmailCode(email: string) {
  const { data, error } = await serviceClient().auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error) throw error;
  const client = anonClient();
  const verified = await client.auth.verifyOtp({
    email,
    token: data.properties.email_otp,
    type: "email",
  });
  if (verified.error) throw verified.error;
  return client;
}

export async function claimsOf(client: Client) {
  const { data, error } = await client.auth.getClaims();
  if (error || !data) throw error ?? new Error("no claims");
  return data.claims;
}

export async function seededBranchId(schoolSlug: string, branchName: string) {
  const { data, error } = await serviceClient()
    .from("school_branches")
    .select("id, schools!inner(slug)")
    .eq("schools.slug", schoolSlug)
    .eq("name", branchName)
    .single();
  if (error) throw error;
  return data.id;
}

/** An HS256 token signed with the wrong secret, claiming whatever it likes. */
export function forgedJwt(claims: Record<string, unknown>) {
  const b64 = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...claims });
  const sig = createHmac(
    "sha256",
    "not-the-project-secret-but-long-enough-0000",
  )
    .update(`${head}.${body}`)
    .digest("base64url");
  return `${head}.${body}.${sig}`;
}

/**
 * Onboards an account the way /welcome does (owner, 2026-12-04: accounts
 * are required, and every product page waits for a name and a username):
 * a unique username from the label, public unless asked.
 */
export async function onboard(
  id: string,
  label: string,
  {
    isPrivate = false,
    fullName,
  }: { isPrivate?: boolean; fullName?: string } = {},
) {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 11) || "t";
  const username = `${/^[a-z]/.test(base) ? base : `t_${base}`}_${crypto.randomUUID().slice(0, 6)}`;
  const { error } = await serviceClient()
    .from("profiles")
    .update({
      full_name:
        fullName ??
        (label.replace(/[^a-zA-Z]+/g, " ").trim() || "Test Learner"),
      username,
      is_private: isPrivate,
      onboarded_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
  return username;
}

/** A confirmed, onboarded account with the demo password, made for one test. */
export async function makeAccount(
  label: string,
  { onboarded = true }: { onboarded?: boolean } = {},
) {
  const email = uniqueEmail(label);
  const { data, error } = await serviceClient().auth.admin.createUser({
    email,
    password: SEED_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  const username = onboarded ? await onboard(data.user.id, label) : null;
  return {
    email,
    id: data.user.id,
    username,
    client: await signInWithPassword(email),
  };
}

export async function schoolIdBySlug(slug: string) {
  const { data, error } = await serviceClient()
    .from("schools")
    .select("id")
    .eq("slug", slug)
    .single();
  if (error) throw error;
  return data.id;
}

/**
 * The learner pays a school's pass, as the webhook leaves it (owner,
 * 2026-11-30: paying is how a learner joins a school): a payment row, then
 * `settle_payment` with the service role. DriveRush's cut is the school's
 * deal, a percentage of the price (owner, 2026-12-06): 25% unless a test set
 * another, rounded down to the shilling as the checkout does.
 */
export async function payThroughSchool(
  userId: string,
  schoolId: string,
  branchId: string,
  amountKes = 700,
  percent = 25,
) {
  const shareKes = Math.floor((amountKes * percent) / 100);
  const service = serviceClient();
  const plan = await service
    .from("plans")
    .select("id")
    .eq("code", "school_pass")
    .single();
  const reference = `dr_${crypto.randomUUID().replaceAll("-", "")}`;
  const inserted = await service.from("payments").insert({
    payer_user_id: userId,
    school_id: schoolId,
    branch_id: branchId,
    plan_id: plan.data!.id,
    amount_kes: amountKes,
    driverush_share_kes: shareKes,
    school_share_kes: amountKes - shareKes,
    deal_percent: percent,
    provider: "paystack",
    provider_ref: reference,
  });
  if (inserted.error) throw inserted.error;
  const settled = await service.rpc("settle_payment", {
    p_reference: reference,
    p_amount_kes: amountKes,
    p_fee_kes: 10.5,
    p_raw: {},
  });
  if (settled.error) throw settled.error;
  return reference;
}

/**
 * The learner pays for a pass of their own (the plan's price, KES 1,200, on
 * their own track),
 * as the webhook leaves it.
 */
export async function payOwnPass(userId: string) {
  const service = serviceClient();
  const plan = await service
    .from("plans")
    .select("id, price_kes")
    .eq("code", "learner_pass")
    .single();
  const amount = plan.data!.price_kes;
  const reference = `dr_${crypto.randomUUID().replaceAll("-", "")}`;
  const inserted = await service.from("payments").insert({
    payer_user_id: userId,
    plan_id: plan.data!.id,
    amount_kes: amount,
    driverush_share_kes: amount,
    school_share_kes: 0,
    provider: "paystack",
    provider_ref: reference,
  });
  if (inserted.error) throw inserted.error;
  const settled = await service.rpc("settle_payment", {
    p_reference: reference,
    p_amount_kes: amount,
    p_fee_kes: 15,
    p_raw: {},
  });
  if (settled.error) throw settled.error;
  return reference;
}

/** Ends every pass on one of the learner's tracks (it ran out ten days ago). */
export async function endTrackPasses(trackId: string) {
  const { error } = await serviceClient()
    .from("learner_subscriptions")
    .update({
      starts_at: new Date(Date.now() - 70 * 86_400_000).toISOString(),
      ends_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    })
    .eq("track_id", trackId);
  if (error) throw error;
}

/** The learner's tracks, read past row level security: own first. */
export async function tracksOf(userId: string) {
  const { data, error } = await serviceClient()
    .from("learner_tracks")
    .select("id, school_id")
    .eq("user_id", userId)
    .order("school_id", { nullsFirst: true });
  if (error) throw error;
  return data;
}

/**
 * The person says yes to their invite from this school (owner, 2026-11-30:
 * no one joins a school at sign-up or hand-over; they accept), signed in as
 * themselves so the invite's own check runs.
 */
export async function acceptInvite(email: string, schoolId: string) {
  const client = await signInWithPassword(email);
  const { data: invites, error } = await client.rpc("my_member_invites");
  if (error) throw error;
  const invite = invites.find((i) => i.school_id === schoolId);
  if (!invite) throw new Error(`${email} has no invite from ${schoolId}`);
  const accepted = await client.rpc("school_accept_member_invite", {
    p_invite_id: invite.invite_id,
  });
  if (accepted.error) throw accepted.error;
}
