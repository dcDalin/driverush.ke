/**
 * Saved progress for the demo learners with an account, in the shape the app
 * saves (`{ json: <the store's saved value> }`, version 1). A few have none,
 * so the dashboards show empty rows too. Every store goes on the learner's
 * own track; the board also on each school track (owner, 2026-11-30: one
 * board per pass), a little further along, as if practised there since.
 */
import type { LearnerSpec } from "../data/people";
import { progressFor } from "../data/progress";
import { sql } from "../local";

export async function seedProgress(
  learners: { spec: LearnerSpec; ordinal: number }[],
) {
  let rows = 0;
  for (const { spec, ordinal } of learners) {
    if (spec.noProgress) continue;
    for (const [store, value] of Object.entries(progressFor(ordinal))) {
      await sql`
        insert into public.learner_progress (user_id, track_id, store, data, version)
        select u.id, private.ensure_own_track(u.id), ${store},
               ${sql.json({ json: value } as never)}, 1
          from auth.users as u where u.email = ${spec.email}
        on conflict (track_id, store) do update set data = excluded.data`;
      rows += 1;
    }
    const board = progressFor(ordinal + 7).board;
    if (board) {
      const added = await sql`
        insert into public.learner_progress (user_id, track_id, store, data, version)
        select t.user_id, t.id, 'board', ${sql.json({ json: board } as never)}, 1
          from public.learner_tracks as t
          join auth.users as u on u.id = t.user_id
         where u.email = ${spec.email} and t.school_id is not null
        on conflict (track_id, store) do update set data = excluded.data`;
      rows += added.count;
    }
  }
  return rows;
}
