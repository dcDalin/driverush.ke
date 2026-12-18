/**
 * Notifications in the demo (owner, 2026-11-30). Most come by themselves:
 * every step above went through the same functions people use, so the
 * audit trail and the bells filled as it went. Here, what only time or a
 * person's choice makes: the daily job's notifications, a few people's
 * preferences, and some read while others wait. Emails the switches allow
 * are in the queue; the local minute job sends them to Mailpit.
 */
import { must, signInAs, sql } from "../local";
import type { SeededSchool } from "./schools";

export async function seedNotifications(schools: Map<string, SeededSchool>) {
  const school = (slug: string) => {
    const found = schools.get(slug);
    if (!found) throw new Error(`No school ${slug}`);
    return found.id;
  };

  // What time brings: passes ending, students quiet or ready.
  const [daily] = await sql<{ made: number }[]>`
    select private.notify_daily() as made`;

  // A branch admin who wants to hear about the whole school.
  const westAdmin = await signInAs("west.admin@blixen.test");
  must(
    "set_notification_scope west.admin",
    await westAdmin.rpc("set_notification_scope", {
      p_school_id: school("blixen"),
      p_scope: "all",
    }),
  );
  // An owner who reads joins in the app, not by email.
  const aaOwner = await signInAs("owner@aa.test");
  must(
    "set_notification_preference owner@aa",
    await aaOwner.rpc("set_notification_preference", {
      p_kind: "learner_joined",
      p_school_id: school("aa"),
      p_in_app: true,
      p_email: false,
    }),
  );
  // One owner has read everything; the others have some waiting.
  const blixenOwner = await signInAs("owner@blixen.test");
  must(
    "mark_notifications_read owner@blixen",
    await blixenOwner.rpc("mark_notifications_read", {}),
  );

  const [counts] = await sql<{ all: number; unread: number; queued: number }[]>`
    select count(*)::int as all,
           count(*) filter (where read_at is null)::int as unread,
           count(*) filter (where email_state = 'queued')::int as queued
      from public.notifications`;
  return { daily: daily?.made ?? 0, ...counts };
}
