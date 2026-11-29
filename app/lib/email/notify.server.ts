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
  bankRequestedEmail,
  inviteWithdrawnEmail,
  monthEndingLearnerEmail,
  monthEndingSchoolEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
} from "./messages";
import { sendEmail } from "./send.server";

/**
 * The site links open: the configured one, never the request's Host
 * (`appOrigin`); locally, the app that sent it.
 */
export function originOf(request: Request) {
  return appOrigin(request);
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

/** To DriveRush (STAFF_ALERT_EMAIL), when an owner sends bank details. */
export async function tellStaffBankRequested(
  input: Parameters<typeof bankRequestedEmail>[0],
) {
  const to = process.env.STAFF_ALERT_EMAIL;
  if (!to) return { sent: false, via: "none" as const };
  return sendEmail({ to, ...bankRequestedEmail(input) });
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

export function tellMonthEndingLearner(
  to: string,
  input: Parameters<typeof monthEndingLearnerEmail>[0],
) {
  return sendEmail({ to, ...monthEndingLearnerEmail(input) });
}

export function tellMonthEndingSchool(
  to: string,
  input: Parameters<typeof monthEndingSchoolEmail>[0],
) {
  return sendEmail({ to, ...monthEndingSchoolEmail(input) });
}
