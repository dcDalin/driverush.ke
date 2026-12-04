/**
 * Emails, built and previewed (React Email components in `supabase/functions/_shared/emails/`, shared with the Edge Functions).
 *
 *   npm run emails:build    writes supabase/templates/*.html for Supabase
 *                           Auth (paste the same into the hosted project's
 *                           Authentication > Emails after a change)
 *   npm run emails:preview  writes every email with sample words to
 *                           .email-preview/ (not committed) to open in a
 *                           browser; local sends also land in Mailpit
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  AUTH_TEMPLATES,
  authTemplateHtml,
} from "../app/emails/auth-templates.server";
import {
  adminEmail,
  adminRemovedEmail,
  bankDecisionEmail,
  dealNoticeEmail,
  inviteWithdrawnEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
} from "../app/lib/email/messages";
import { notificationEmail } from "../supabase/functions/_shared/emails/notification.tsx";

const ROOT = join(import.meta.dirname, "..");
const mode = process.argv[2];

if (mode === "build") {
  for (const name of AUTH_TEMPLATES) {
    writeFileSync(
      join(ROOT, "supabase/templates", `${name}.html`),
      authTemplateHtml(name),
    );
  }
  console.log(`Wrote ${AUTH_TEMPLATES.length} Auth templates.`);
} else if (mode === "preview") {
  const origin = "http://localhost:5730";
  const school = "Heltz Driving Academy";
  const out = join(ROOT, ".email-preview");
  mkdirSync(out, { recursive: true });
  const samples: Record<string, { subject: string; html: string }> = {
    "owner-handover": ownerEmail({
      school,
      origin,
      done: ["your logo", "3 branches"],
      left: ["your bank", "your students"],
    }),
    "admin-added": adminEmail({
      school,
      branches: ["Nairobi CBD"],
      origin,
    }),
    "student-invite": studentEmail({
      school,
      branch: "Nairobi CBD",
      linkId: "sample",
      origin,
    }),
    "admin-removed": adminRemovedEmail({ school, origin }),
    "student-released": studentReleasedEmail({ school, origin }),
    "invite-withdrawn": inviteWithdrawnEmail({ school, origin }),
    "bank-approved": bankDecisionEmail({
      school,
      approved: true,
      bank: "KCB ••1188",
      note: null,
      origin,
    }),
    "bank-refused": bankDecisionEmail({
      school,
      approved: false,
      bank: "KCB ••1188",
      note: "The account name does not match the school.",
      origin,
    }),
    // A school's deal with DriveRush (the agreement PDF rides along).
    "deal-notice": dealNoticeEmail({
      school,
      shareKes: 300,
      minSchoolShareKes: 50,
      startsOn: "2026-12-03",
      endsOn: "2027-06-03",
      note: "Launch partner rate.",
      first: true,
      priceKes: 700,
      schoolId: "sample",
      origin,
    }),
    // A notification email (the Edge Function's): the bell's words.
    "notification-bank-to-check": notificationEmail({
      kind: "bank_to_check",
      params: { school },
      path: "/console/payments",
      schoolName: null,
      origin,
      stopHref: `${origin}/account/notifications/stop?t=sample`,
    }),
  };
  for (const name of AUTH_TEMPLATES)
    samples[`auth-${name}`] = {
      subject: name,
      html: authTemplateHtml(name)
        .replaceAll("{{ .Token }}", "482913")
        .replaceAll("{{ .Email }}", "wanjiku@example.com")
        .replaceAll("{{ .SiteURL }}", origin),
    };
  const index = Object.entries(samples)
    .map(
      ([name, m]) =>
        `<li><a href="${name}.html">${name}</a>: ${m.subject}</li>`,
    )
    .join("\n");
  for (const [name, m] of Object.entries(samples))
    writeFileSync(join(out, `${name}.html`), m.html);
  writeFileSync(
    join(out, "index.html"),
    `<!doctype html><meta charset="utf-8"><title>DriveRush emails</title><ul>${index}</ul>`,
  );
  console.log(
    `Wrote ${Object.keys(samples).length} emails to .email-preview/ (open index.html).`,
  );
} else {
  console.error("Usage: tsx scripts/emails.tsx build|preview");
  process.exit(1);
}
