/**
 * Removes what the test suites made in the shared local database, so the
 * seeded demo (Heltz, Top Gear, their learners) looks the way the seed left
 * it after `npm run test:db` or `npm run test:e2e`. Only test-made things:
 * schools whose short names the tests use (`route-…`, `sec-…`, `e2e-…`,
 * `journey-…`) and accounts on the tests' own email domains (`@routes.test`,
 * `@vitest.test`, `@security.test`, `@e2e.test`), with their links and payments. Run as the
 * last step of each suite (vitest's global setup teardown, Playwright's
 * global teardown); never against anything but the local stack.
 */
import { createClient } from "@supabase/supabase-js";

import type { Database } from "~/database/types";

export const TEST_SLUG =
  /^(setup|db|journey|route|route-setup|sec|e2e|e2e-setup)-[a-z0-9]+$/;
export const TEST_EMAIL = /@(routes|vitest|security|e2e)\.test$/i;
const DOMAINS = ["routes.test", "vitest.test", "security.test", "e2e.test"];

export async function removeTestLeftovers(url: string, serviceRoleKey: string) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error(`Refusing to clean anything but the local stack (${url}).`);
  }
  const db = createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: schools } = await db.from("schools").select("id, slug");
  const testSchools = (schools ?? []).filter((s) => TEST_SLUG.test(s.slug));
  if (testSchools.length) {
    await db
      .from("schools")
      .delete()
      .in(
        "id",
        testSchools.map((s) => s.id),
      );
  }

  // Promotions the specs sold (short names `e2e-…`) and their advertisers
  // ("E2E …"): a left-over ad would show in the next run's scenes. Their
  // audit rows stay (no foreign keys, by design). One that was on is never
  // deleted (`promo_was_live`); test-made ones forget they were, first.
  await db
    .from("promos")
    .update({ active: false, first_active_at: null })
    .like("slug", "e2e-%");
  await db.from("promos").delete().like("slug", "e2e-%");
  await db.from("advertisers").delete().like("name", "E2E %");
  // What the runs told the demo schools' people about their test students
  // (a test school's own notifications and audit trail went with it above).
  const { data: testLinks } = await db
    .from("school_student_links")
    .select("id")
    .or(DOMAINS.map((d) => `email.ilike.%@${d}`).join(","));
  const linkIds = (testLinks ?? []).map((l) => l.id);
  for (let i = 0; i < linkIds.length; i += 200) {
    await db
      .from("notifications")
      .delete()
      .in("student_link_id", linkIds.slice(i, i + 200));
  }
  await db
    .from("school_student_links")
    .delete()
    .or(DOMAINS.map((d) => `email.ilike.%@${d}`).join(","));
  await db
    .from("school_member_invites")
    .delete()
    .or(DOMAINS.map((d) => `email.ilike.%@${d}`).join(","));

  const users: string[] = [];
  for (let page = 1; ; page += 1) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const batch = data?.users ?? [];
    for (const u of batch)
      if (u.email && TEST_EMAIL.test(u.email)) users.push(u.id);
    if (batch.length < 1000) break;
  }
  if (users.length) {
    await db.from("payments").delete().in("payer_user_id", users);
    for (const id of users) await db.auth.admin.deleteUser(id);
  }
  return { schools: testSchools.length, users: users.length };
}
