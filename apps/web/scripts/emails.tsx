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
  adminEmail,
  adminRemovedEmail,
  bankChangeEmail,
  bankDecisionEmail,
  dealNoticeEmail,
  inviteWithdrawnEmail,
  ownerEmail,
  studentEmail,
  studentReleasedEmail,
  welcomeAdminEmail,
  welcomeLearnerEmail,
  welcomeOwnerEmail,
} from "../../../supabase/functions/_shared/emails/messages.ts";
import { notificationEmail } from "../../../supabase/functions/_shared/emails/notification.tsx";
import { withUnsubscribe } from "../../../supabase/functions/_shared/emails/unsubscribe.tsx";
import {
  AUTH_TEMPLATES,
  authTemplateHtml,
} from "../app/emails/auth-templates.server";

const ROOT = join(import.meta.dirname, "..");
const mode = process.argv[2];

if (mode === "build") {
  for (const name of AUTH_TEMPLATES) {
    writeFileSync(
      join(ROOT, "../../supabase/templates", `${name}.html`),
      authTemplateHtml(name),
    );
  }
  console.log(`Wrote ${AUTH_TEMPLATES.length} Auth templates.`);
} else if (mode === "preview") {
  const origin = "http://localhost:5730";
  const school = "Heltz Driving Academy";
  const out = join(ROOT, ".email-preview");
  mkdirSync(out, { recursive: true });
  // DriveRush's own emails carry the unsubscribe block (owner, 2026-12-21).
  const own = (essential: boolean) => ({
    href: `${origin}/account/notifications/unsubscribe?t=sample`,
    essential,
  });
  const samples: Record<string, { subject: string; html: string }> = {
    "owner-handover": withUnsubscribe(own(false), () =>
      ownerEmail({
        school,
        origin,
        done: ["your logo", "3 branches"],
        left: ["your bank", "your students"],
      }),
    ),
    "admin-added": withUnsubscribe(own(false), () =>
      adminEmail({
        school,
        branches: ["Nairobi CBD"],
        origin,
      }),
    ),
    "student-invite": withUnsubscribe(own(false), () =>
      studentEmail({
        school,
        branch: "Nairobi CBD",
        linkId: "sample",
        origin,
      }),
    ),
    // The welcomes (owner, 2026-12-08): once, on joining.
    "welcome-learner": withUnsubscribe(own(false), () =>
      welcomeLearnerEmail({
        fullName: "Wanjiku Kamau",
        username: "wanjiku",
        inviteCode: "K7MQ3XRA",
        origin,
      }),
    ),
    "welcome-owner": withUnsubscribe(own(false), () =>
      welcomeOwnerEmail({
        fullName: "Peter Otieno",
        school,
        schoolId: "sample",
        origin,
      }),
    ),
    "welcome-admin": withUnsubscribe(own(false), () =>
      welcomeAdminEmail({
        fullName: "Achieng Odhiambo",
        school,
        schoolId: "sample",
        origin,
      }),
    ),
    "admin-removed": withUnsubscribe(own(false), () =>
      adminRemovedEmail({ school, origin }),
    ),
    "student-released": withUnsubscribe(own(false), () =>
      studentReleasedEmail({ school, origin }),
    ),
    "invite-withdrawn": withUnsubscribe(own(false), () =>
      inviteWithdrawnEmail({ school, origin }),
    ),
    "bank-approved": withUnsubscribe(own(true), () =>
      bankDecisionEmail({
        school,
        approved: true,
        bank: "KCB ••1188",
        note: null,
        origin,
      }),
    ),
    "bank-refused": withUnsubscribe(own(true), () =>
      bankDecisionEmail({
        school,
        approved: false,
        bank: "KCB ••1188",
        note: "The account name does not match the school.",
        origin,
      }),
    ),
    // Every owner, each time the bank changes (owner, 2026-12-15).
    "bank-change-requested": withUnsubscribe(own(true), () =>
      bankChangeEmail({
        school,
        schoolId: "sample",
        bank: "Equity Bank Kenya Ltd ••3868",
        accountName: "Heltz Driving Academy Ltd",
        state: "requested",
        at: new Date().toISOString(),
        origin,
      }),
    ),
    "bank-change-set": withUnsubscribe(own(true), () =>
      bankChangeEmail({
        school,
        schoolId: "sample",
        bank: "Equity Bank Kenya Ltd ••3868",
        accountName: "Heltz Driving Academy Ltd",
        state: "set",
        at: new Date().toISOString(),
        origin,
      }),
    ),
    // A school's deal with DriveRush (the agreement PDF rides along).
    "deal-notice": withUnsubscribe(own(true), () =>
      dealNoticeEmail({
        school,
        percent: 25,
        minPriceKes: 100,
        startsOn: "2026-12-03",
        endsOn: "2027-06-03",
        note: "Launch partner rate.",
        first: true,
        priceKes: 700,
        schoolId: "sample",
        origin,
      }),
    ),
    // The follow-ups (owner, 2026-12-08): the Edge Function's, from the
    // daily and weekly jobs (notification_follow_ups.sql).
    ...Object.fromEntries(
      (
        [
          ["follow-up-first-drive", "first_drive", {}, "/home"],
          [
            "follow-up-free-road-done",
            "free_road_done",
            {
              count: 22,
              price: 10,
              list: 1200,
              ends: "2026-12-31T20:59:00Z",
              code: "K7MQ3XRA",
            },
            "/pass",
          ],
          [
            "follow-up-invite-friends",
            "invite_friends",
            { days: 3, code: "K7MQ3XRA" },
            "/account/invites",
          ],
          [
            "follow-up-come-back",
            "come_back",
            { count: 9, level: "Lane options: turning right" },
            "/home",
          ],
          [
            "follow-up-test-7-days",
            "test_countdown",
            { days: 7, starts: "2026-12-15", price: 1200 },
            "/home",
          ],
          [
            "follow-up-test-tomorrow",
            "test_countdown",
            { days: 1, starts: "2026-12-15", full: true },
            "/home",
          ],
          [
            "follow-up-school-setup",
            "school_setup_left",
            { school },
            "/school/sample",
          ],
          [
            "follow-up-school-week",
            "school_week",
            { school, count: 14, active: 9, joined: 3, ready: 2 },
            "/school/sample/students",
          ],
        ] as const
      ).map(([file, kind, params, path]) => [
        file,
        notificationEmail({
          kind,
          params,
          path,
          schoolName: null,
          name: "Wanjiku Kamau",
          origin,
          stopHref: `${origin}/account/notifications/stop?t=sample`,
          unsubscribeHref: `${origin}/account/notifications/unsubscribe?t=sample`,
        }),
      ]),
    ),
    // A notification email (the Edge Function's): the bell's words.
    "notification-bank-to-check": notificationEmail({
      kind: "bank_to_check",
      params: { school },
      path: "/console/payments",
      schoolName: null,
      origin,
      stopHref: `${origin}/account/notifications/stop?t=sample`,
      unsubscribeHref: `${origin}/account/notifications/unsubscribe?t=sample`,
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
