/**
 * DriveRush's public contact details: one source for the site (the footer,
 * `tel:` and `mailto:` links, the Organization JSON-LD: `SITE.contact` in
 * `app/lib/site.ts`) and every email's "Talk to us" card, in the app and the
 * Edge Functions. `phone` is E.164 (what links and schema want),
 * `phoneDisplay` is how it reads. `email` is forwarded to the owner's inbox
 * by Cloudflare Email Routing (2026-12-13); Resend sends from the
 * `send.` subdomain, so the two never meet.
 */
export const CONTACT = {
  phone: "+254715973838",
  phoneDisplay: "+254 715 973 838",
  email: "hello@driverush.ke",
} as const;
