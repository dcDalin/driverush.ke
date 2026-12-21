/**
 * The emails DriveRush sends itself (owner, 2026-12-09): the SQL that makes
 * a change queues one in `public.outbound_emails` (`private.queue_email`),
 * and the Edge Function `notification-emails` renders it here and sends it.
 * Each kind's params are checked with zod: what the database wrote is what
 * the words need, nothing read again at send time. Plain TypeScript, so the
 * route tests render the same emails in Node.
 */
import { z } from "zod";

import { agreementPdf, toBase64 } from "../pdf/agreement.ts";
import type { Email } from "../send-email.ts";
import {
  adminEmail,
  adminRemovedEmail,
  bankChangeEmail,
  bankDecisionEmail,
  dealNoticeEmail,
  freePassEmail,
  handOverLists,
  inviteWithdrawnEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
  welcomeAdminEmail,
  welcomeLearnerEmail,
  welcomeOwnerEmail,
} from "./messages.ts";
import { agreementFileName } from "./deal-words.ts";
import { unsubscribeHeaders, withUnsubscribe } from "./unsubscribe.tsx";

const School = z.object({ school: z.string().min(1) });

/** What a school had at its first hand-over (`handOverLists`). */
const Setup = z.object({
  logo: z.boolean(),
  profile: z.boolean(),
  branches: z.number().int().min(0),
  admins: z.number().int().min(0),
  livery: z.enum(["live", "draft", "none"]),
});

export const OUTBOUND = {
  student_invite: School.extend({
    branch: z.string().nullable(),
    linkId: z.uuid(),
  }),
  student_released: School,
  invite_withdrawn: School,
  admin_invite: School.extend({ branches: z.array(z.string()) }),
  admin_removed: School,
  owner_invite: School.extend({ setup: Setup.nullable().optional() }),
  bank_decision: School.extend({
    approved: z.boolean(),
    bank: z.string(),
    note: z.string().nullable(),
  }),
  // A bank sent by an owner, or set by DriveRush (owner, 2026-12-15): the
  // masked label only, never an account number.
  bank_change: School.extend({
    schoolId: z.uuid(),
    bank: z.string().min(1),
    accountName: z.string().nullable(),
    state: z.enum(["requested", "set"]),
    // The database's timestamptz as JSON; any form Date reads will do, so
    // this warning is never dropped over a format.
    at: z.string().refine((at) => !Number.isNaN(Date.parse(at))),
  }),
  deal_notice: School.extend({
    dealId: z.uuid(),
    schoolId: z.uuid(),
    slug: z.string(),
    percent: z.number(),
    // Live classes (owner, 2026-12-18); absent in emails queued before them.
    livePercent: z.number().nullable().optional(),
    startsOn: z.string(),
    endsOn: z.string(),
    note: z.string().nullable(),
    createdAt: z.string(),
    first: z.boolean(),
    minPriceKes: z.number(),
    priceKes: z.number().nullable(),
  }),
  welcome_learner: z.object({
    userId: z.uuid(),
    fullName: z.string().nullable(),
    username: z.string().nullable(),
    inviteCode: z.string().nullable(),
  }),
  welcome_owner: School.extend({
    inviteId: z.uuid(),
    schoolId: z.uuid(),
    fullName: z.string().nullable(),
  }),
  welcome_admin: School.extend({
    inviteId: z.uuid(),
    schoolId: z.uuid(),
    fullName: z.string().nullable(),
  }),
  // A free pass from the su (owner, 2026-12-18).
  free_pass_invite: z.object({
    inviteId: z.uuid(),
    fullName: z.string().nullable(),
    months: z.number().int().min(1).max(12),
  }),
} as const;

export type OutboundKind = keyof typeof OUTBOUND;
export const OUTBOUND_KINDS = Object.keys(OUTBOUND) as OutboundKind[];

export type QueuedEmail = {
  id: string;
  kind: string;
  to: string;
  params: unknown;
};

/**
 * The emails that still go to an address that unsubscribed from all
 * emails (owner, 2026-12-21): a school's deal and bank. Mirrors
 * `private.essential_email` (`notifications/functions/email_unsubscribes.sql`).
 */
export const ESSENTIAL_OUTBOUND: readonly OutboundKind[] = [
  "deal_notice",
  "bank_decision",
  "bank_change",
];

/**
 * The email to send, or null for a kind or params the words do not know.
 * With `unsubscribeHref` (the signed link, owner 2026-12-21) it carries
 * the "Unsubscribe from all emails" block and, unless it is essential, the
 * List-Unsubscribe headers.
 */
export function renderOutbound(
  queued: QueuedEmail,
  origin: string,
  unsubscribeHref?: string,
): Email | null {
  const unsubscribe = unsubscribeHref
    ? {
        href: unsubscribeHref,
        essential: ESSENTIAL_OUTBOUND.some((k) => k === queued.kind),
      }
    : null;
  const mail = withUnsubscribe(unsubscribe, () => {
    const built = outboundBody(queued, origin);
    return built ?? { text: "", missing: true as const };
  });
  if ("missing" in mail) return null;
  const headers = unsubscribeHeaders(unsubscribe);
  return headers ? { ...mail, headers: { ...mail.headers, ...headers } } : mail;
}

function outboundBody(queued: QueuedEmail, origin: string): Email | null {
  const site = origin.replace(/\/$/, "");
  const to = queued.to;
  const parse = <K extends OutboundKind>(kind: K) => {
    const parsed = OUTBOUND[kind].safeParse(queued.params);
    return parsed.success
      ? (parsed.data as z.infer<(typeof OUTBOUND)[K]>)
      : null;
  };
  // One key per queued row: a send that worked but whose ack was lost is
  // never sent twice on the retry.
  const key = `outbound/${queued.id}`;
  switch (queued.kind) {
    case "student_invite": {
      const p = parse("student_invite");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...studentEmail({ ...p, origin: site }),
        }
      );
    }
    case "student_released": {
      const p = parse("student_released");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...studentReleasedEmail({ ...p, origin: site }),
        }
      );
    }
    case "invite_withdrawn": {
      const p = parse("invite_withdrawn");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...inviteWithdrawnEmail({ ...p, origin: site }),
        }
      );
    }
    case "admin_invite": {
      const p = parse("admin_invite");
      return (
        p && { to, idempotencyKey: key, ...adminEmail({ ...p, origin: site }) }
      );
    }
    case "admin_removed": {
      const p = parse("admin_removed");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...adminRemovedEmail({ ...p, origin: site }),
        }
      );
    }
    case "owner_invite": {
      const p = parse("owner_invite");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...ownerEmail({
            school: p.school,
            origin: site,
            ...(p.setup ? handOverLists(p.setup) : {}),
          }),
        }
      );
    }
    case "bank_decision": {
      const p = parse("bank_decision");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...bankDecisionEmail({ ...p, origin: site }),
        }
      );
    }
    case "bank_change": {
      const p = parse("bank_change");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...bankChangeEmail({ ...p, origin: site }),
        }
      );
    }
    case "deal_notice": {
      const p = parse("deal_notice");
      if (!p) return null;
      const pdf = agreementPdf({
        school: p.school,
        deal: {
          id: p.dealId,
          driverush_percent: p.percent,
          live_percent: p.livePercent ?? null,
          starts_on: p.startsOn,
          ends_on: p.endsOn,
          note: p.note,
          created_at: p.createdAt,
        },
        minPriceKes: p.minPriceKes,
        priceKes: p.priceKes,
        pageUrl: `${site}/school/${p.schoolId}/agreement`,
      });
      return {
        to,
        idempotencyKey: key,
        ...dealNoticeEmail({ ...p, origin: site }),
        attachments: [
          {
            filename: agreementFileName(p.slug, p.startsOn),
            contentBase64: toBase64(pdf),
            contentType: "application/pdf",
          },
        ],
      };
    }
    case "welcome_learner": {
      const p = parse("welcome_learner");
      return (
        p && {
          to,
          idempotencyKey: `welcome-learner/${p.userId}`,
          ...welcomeLearnerEmail({ ...p, origin: site }),
        }
      );
    }
    case "welcome_owner":
    case "welcome_admin": {
      const p = parse(queued.kind);
      if (!p) return null;
      const words =
        queued.kind === "welcome_owner" ? welcomeOwnerEmail : welcomeAdminEmail;
      return {
        to,
        idempotencyKey: `welcome-team/${p.inviteId}`,
        ...words({ ...p, origin: site }),
      };
    }
    case "free_pass_invite": {
      const p = parse("free_pass_invite");
      return (
        p && {
          to,
          idempotencyKey: key,
          ...freePassEmail({ ...p, origin: site }),
        }
      );
    }
    default:
      return null;
  }
}
