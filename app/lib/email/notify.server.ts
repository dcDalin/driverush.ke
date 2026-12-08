/**
 * Who gets told what, after a change is saved. Each sends one email through
 * `sendEmail` (never throws). Actions send them through `afterResponse`: on
 * Vercel after the answer has gone, elsewhere awaited, so a test or a local
 * run sees it land in Mailpit before the toast.
 */
import { appOrigin } from "~/lib/server/app-origin.server";

import {
  adminEmail,
  adminRemovedEmail,
  bankDecisionEmail,
  dealNoticeEmail,
  inviteWithdrawnEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
  welcomeAdminEmail,
  welcomeLearnerEmail,
  welcomeOwnerEmail,
} from "./messages";
import { type Attachment, sendEmail } from "./send.server";

/** The site links open: the configured one, never the request's Host. */
export function originOf(_request?: Request) {
  return appOrigin();
}

export function tellOwner(to: string, input: Parameters<typeof ownerEmail>[0]) {
  return sendEmail({ to, ...ownerEmail(input) });
}

export function tellAdmin(to: string, input: Parameters<typeof adminEmail>[0]) {
  return sendEmail({ to, ...adminEmail(input) });
}

export function tellStudent(
  to: string,
  input: Parameters<typeof studentEmail>[0],
) {
  return sendEmail({ to, ...studentEmail(input) });
}

export function tellBankDecision(
  to: string,
  input: Parameters<typeof bankDecisionEmail>[0],
) {
  return sendEmail({ to, ...bankDecisionEmail(input) });
}

export function tellAdminRemoved(
  to: string,
  input: Parameters<typeof adminRemovedEmail>[0],
) {
  return sendEmail({ to, ...adminRemovedEmail(input) });
}

export function tellStudentReleased(
  to: string,
  input: Parameters<typeof studentReleasedEmail>[0],
) {
  return sendEmail({ to, ...studentReleasedEmail(input) });
}

export function tellInviteWithdrawn(
  to: string,
  input: Parameters<typeof inviteWithdrawnEmail>[0],
) {
  return sendEmail({ to, ...inviteWithdrawnEmail(input) });
}

/** A school's deal, with its agreement attached as a PDF. */
export function tellDeal(
  to: string,
  input: Parameters<typeof dealNoticeEmail>[0],
  pdf: Attachment,
) {
  return sendEmail({ to, ...dealNoticeEmail(input), attachments: [pdf] });
}

/** A learner's welcome, once, after `/welcome` (keyed on the account). */
export function welcomeLearner(
  to: string,
  userId: string,
  input: Parameters<typeof welcomeLearnerEmail>[0],
) {
  return sendEmail({
    to,
    ...welcomeLearnerEmail(input),
    idempotencyKey: `welcome-learner/${userId}`,
  });
}

/** A school team's welcome, once, after the person accepts their invite. */
export function welcomeToTeam(
  to: string,
  inviteId: string,
  role: "owner" | "admin",
  input: Parameters<typeof welcomeOwnerEmail>[0],
) {
  const message =
    role === "owner" ? welcomeOwnerEmail(input) : welcomeAdminEmail(input);
  return sendEmail({
    to,
    ...message,
    idempotencyKey: `welcome-team/${inviteId}`,
  });
}
