/**
 * Learner invites (owner, 2026-12-03): every account has a link,
 * `driverush.ke/i/<code>`. A friend who opens it and makes an account
 * within a day counts as invited; when they buy a pass, the inviter gets
 * 7 free days. The rules live in the database
 * (`supabase/schemas/_private/invite_codes.sql`,
 * `referrals/functions/referrals.sql`); these constants mirror them, and
 * the unit and db tests check both. The guide is `docs/invites.md`.
 */
import { SITE } from "~/lib/site";

/** Digits 2 to 9 and the capitals without I, L and O: nothing to misread. */
export const INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const INVITE_CODE_LENGTH = 8;
/** The free days an inviter earns when a friend buys a pass. */
export { REWARD_DAYS } from "~shared/invite-days.ts";
import { REWARD_DAYS } from "~shared/invite-days.ts";
/** How long after sign-up a friend's invite may still be recorded. */
export const CLAIM_HOURS = 24;

/** The httpOnly cookie that carries the code from `/i/:code` to sign-up. */
export const REF_COOKIE = "dr_ref";
/**
 * Its readable twin, holding no code: tells the browser a claim is waiting,
 * so it asks `/api/me/referral` once after sign-in and never otherwise.
 */
export const REF_PENDING_COOKIE = "dr_ref_pending";
/** Both last 30 days. */
export const REF_COOKIE_DAYS = 30;

const CODE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

/**
 * A code as typed or pasted, made canonical (trimmed, capitals), or null
 * when it cannot be one. Lower case is accepted: links get retyped.
 */
export function normaliseInviteCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The link a learner shares. */
export function inviteUrl(code: string, origin: string = SITE.url): string {
  return `${origin.replace(/\/$/, "")}/i/${code}`;
}

/** The words that travel with the link (WhatsApp first): no hype, no dashes. */
export function inviteMessage(url: string): string {
  return `I'm practising for the driving test on DriveRush: the Model Town Board, road signs and theory, free to start. Try it with my link: ${url}`;
}

/** The reward in one line, the same everywhere it is offered. */
export const REWARD_LINE = `Invite a friend: when they get a pass, you get ${REWARD_DAYS} days free.`;

/** Whether the browser holds a claim waiting for an account. */
export function claimPending(cookie: string): boolean {
  return cookie
    .split(";")
    .some((part) => part.trim().startsWith(`${REF_PENDING_COOKIE}=`));
}
