/**
 * DriveRush's public contact details: one source for the site (the footer,
 * `tel:` and `mailto:` links, the Organization JSON-LD: `SITE.contact` in
 * `app/lib/site.ts`) and every email's "Talk to us" card, in the app and the
 * Edge Functions. `phone` is E.164 (what links and schema want),
 * `phoneDisplay` is how it reads.
 */
export const CONTACT = {
  phone: "+254715973838",
  phoneDisplay: "+254 715 973 838",
  email: "mcdalinoluoch@gmail.com",
} as const;
