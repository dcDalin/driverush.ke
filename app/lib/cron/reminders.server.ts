/**
 * The nightly reminder (owner, 2026-11-28): a few days before a free school
 * month ends, the learner and the school (its owner and the branch's admins)
 * are emailed once; the school can renew it from its students list. A month
 * a pass keeps open is left out (it ends with the pass).
 */
import { getSupabaseServiceClient } from "~/database/supabase/service.server";
import {
  tellMonthEndingLearner,
  tellMonthEndingSchool,
} from "~/lib/email/notify.server";

/** Told this long before the month ends. */
export const REMIND_BEFORE = "3 days";

export async function sendMonthReminders(origin: string) {
  const db = getSupabaseServiceClient();
  const { data, error } = await db.rpc("links_ending_soon", {
    p_within: REMIND_BEFORE,
  });
  if (error) throw error;
  const told: string[] = [];
  for (const link of data) {
    await tellMonthEndingLearner(link.learner_email, {
      school: link.school_name,
      endsAt: link.ends_at,
      origin,
    });
    await Promise.all(
      (link.staff_emails ?? []).map((to) =>
        tellMonthEndingSchool(to, {
          school: link.school_name,
          learner: link.learner_email,
          branch: link.branch_name,
          endsAt: link.ends_at,
          origin,
          schoolId: link.school_id,
        }),
      ),
    );
    told.push(link.link_id);
  }
  if (told.length) {
    const marked = await db.rpc("mark_links_reminded", { p_link_ids: told });
    if (marked.error) throw marked.error;
  }
  return { reminded: told.length };
}
