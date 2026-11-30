/**
 * Saved progress for the demo learners with an account, in the shape the app
 * saves (`{ json: <the store's saved value> }`, version 1): the NTSA test
 * card and today's drive, on the learner's own track. A few have none, so
 * the dashboards show empty rows too. The board and the streak come from
 * their practice (`steps/events.ts`), so the stores and the tables agree.
 */
import type { LearnerSpec } from "../data/people";
import { progressFor } from "../data/progress";
import { sql } from "../local";

const FROM_PRACTICE = new Set(["board", "streak"]);

export async function seedProgress(
  learners: { spec: LearnerSpec; ordinal: number }[],
) {
  let rows = 0;
  for (const { spec, ordinal } of learners) {
    if (spec.noProgress) continue;
    for (const [store, value] of Object.entries(progressFor(ordinal))) {
      if (FROM_PRACTICE.has(store)) continue;
      await sql`
        insert into public.learner_progress (user_id, track_id, store, data, version)
        select u.id, private.ensure_own_track(u.id), ${store},
               ${sql.json({ json: value } as never)}, 1
          from auth.users as u where u.email = ${spec.email}
        on conflict (track_id, store) do update set data = excluded.data`;
      rows += 1;
    }
  }
  return rows;
}
