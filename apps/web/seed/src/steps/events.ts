/**
 * The demo learners' practice, sent through the insert the phone uses
 * (`private.ingest_learner_events`, without the hourly cap), so every
 * progress table is built the real way. A school's pass bought during the
 * seed is first moved back two weeks (with its revenue schedule), as if
 * bought then, so the school sees practice on its track; practice before the
 * pass stays on the learner's own track, as on a phone. Each track's board
 * store and the streak are then saved to match, as the phone would.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  boardBlob,
  practicePlan,
  type SeedEvent,
  type SeedLesson,
  streakBlob,
} from "../data/events";
import type { LearnerSpec } from "../data/people";
import { sql } from "../local";

const JOINED_DAYS_AGO = 14;

type Pass = { track_id: string; starts_at: Date; ends_at: Date };

function signCodes(root: string): string[] {
  const catalog = JSON.parse(
    readFileSync(join(root, "../../supabase/catalog/catalog.json"), "utf8"),
  ) as { signs: { code: string; pelican: string | null; retired?: string }[] };
  return catalog.signs
    .filter((s) => s.pelican && !s.retired)
    .map((s) => s.code);
}

/** The theory lessons, in course order, with their blocks (from the catalog). */
function theoryLessons(root: string): SeedLesson[] {
  const catalog = JSON.parse(
    readFileSync(join(root, "../../supabase/catalog/catalog.json"), "utf8"),
  ) as {
    levels: {
      id: string;
      course: string;
      kind: string;
      position: number;
      retired?: string;
    }[];
    blocks?: {
      level: string;
      id: string;
      position: number;
      hash: string;
      scored: boolean;
      skills: string[];
      retired?: string;
    }[];
  };
  // The theory course's own: board lessons are kind "lesson" too, and are
  // board practice (on the board's track, in its saved board).
  const theory = catalog.levels
    .filter(
      (l) =>
        l.course === "theory" &&
        (l.kind === "lesson" || l.kind === "road_test") &&
        !l.retired,
    )
    .sort((a, b) => a.position - b.position);
  return theory
    .filter((l) => l.kind === "lesson")
    .map((l) => ({
      id: l.id,
      roadTest: ((next) => (next?.kind === "road_test" ? next.id : undefined))(
        theory[theory.indexOf(l) + 1],
      ),
      blocks: (catalog.blocks ?? [])
        .filter((b) => b.level === l.id && !b.retired)
        .sort((a, b) => a.position - b.position)
        .map(({ id, hash, scored, skills }) => ({ id, hash, scored, skills })),
    }));
}

/** The school track whose pass ran at `at` (the chosen one first), else the own track. */
function trackAt(at: number, passes: Pass[], chosen: string, own: string) {
  const running = passes.filter(
    (p) => p.starts_at.getTime() <= at && p.ends_at.getTime() > at,
  );
  return (
    (running.find((p) => p.track_id === chosen) ?? running[0])?.track_id ?? own
  );
}

export async function seedEvents(
  root: string,
  learners: { spec: LearnerSpec; ordinal: number }[],
) {
  const codes = signCodes(root);
  const lessons = theoryLessons(root);
  let sent = 0;
  for (const { spec, ordinal } of learners) {
    if (spec.noProgress) continue;
    const [user] = await sql<{ id: string; own: string }[]>`
      select u.id, private.ensure_own_track(u.id) as own from auth.users as u where u.email = ${spec.email}`;
    if (!user) continue;

    // A school pass bought just now: as if bought two weeks ago.
    await sql`
      with moved as (
        update public.learner_subscriptions as s
           set starts_at = s.starts_at - make_interval(days => ${JOINED_DAYS_AGO}),
               ends_at = s.ends_at - make_interval(days => ${JOINED_DAYS_AGO})
          from public.learner_tracks as t
         where t.id = s.track_id and t.school_id is not null and s.user_id = ${user.id}
           and s.status = 'active' and s.starts_at > now() - interval '5 days'
        returning s.payment_id, t.school_id
      ), schedules as (
        update public.revenue_schedules
           set starts_at = starts_at - make_interval(days => ${JOINED_DAYS_AGO}),
               ends_at = ends_at - make_interval(days => ${JOINED_DAYS_AGO})
         where payment_id in (select payment_id from moved)
      )
      -- Joined the school then too (the enrolment the school sees).
      update public.school_student_links as l
         set starts_at = l.starts_at - make_interval(days => ${JOINED_DAYS_AGO}),
             added_at = least(l.added_at, l.starts_at - make_interval(days => ${JOINED_DAYS_AGO}))
       where l.user_id = ${user.id} and l.status = 'active'
         and l.school_id in (select school_id from moved)
         and l.starts_at > now() - interval '5 days'`;

    const passes = await sql<Pass[]>`
      select s.track_id, s.starts_at, s.ends_at
        from public.learner_subscriptions as s
        join public.learner_tracks as t on t.id = s.track_id
       where s.user_id = ${user.id} and t.school_id is not null and s.status = 'active'`;
    const [{ chosen } = { chosen: user.own }] = await sql<{ chosen: string }[]>`
      select private.chosen_track_id(${user.id}) as chosen`;

    const plan = practicePlan(spec.email, ordinal, codes, lessons);
    // The account was made before the first practice (the insert moves
    // anything older up to the account's creation).
    const first = plan.events[0]?.at;
    if (first !== undefined)
      await sql`
        update auth.users set created_at = least(coalesce(created_at, now()), ${new Date(first - 3_600_000)})
         where id = ${user.id}`;
    const onTrack = (e: SeedEvent) => ({
      ...e,
      track: trackAt(e.at, passes, chosen, user.own),
    });
    for (let i = 0; i < plan.events.length; i += 200) {
      const batch = plan.events.slice(i, i + 200).map(onTrack);
      const [answer] = await sql<
        {
          r: { accepted: string[]; rejected: { id: string; reason: string }[] };
        }[]
      >`
        select private.ingest_learner_events(${user.id}, now(), ${sql.json(batch as never)}, now(), false) as r`;
      const rejected = answer?.r.rejected ?? [];
      if (rejected.length > 0)
        throw new Error(
          `${spec.email}: ${rejected.length} events refused (${rejected[0]?.reason})`,
        );
      sent += answer?.r.accepted.length ?? 0;
    }

    // The board each track's phone would have saved: the own track's levels
    // done on it; a school track's, everything done before its pass ended
    // (copied at joining, then practised there).
    const ownDone = plan.done.filter(
      (d) => trackAt(d.at, passes, chosen, user.own) === user.own,
    );
    const blobs = new Map<string, typeof plan.done>([[user.own, ownDone]]);
    // A renewed track has two passes: its board runs to the later one's end
    // (the passes come back in no set order, so never the last one read).
    const trackEnds = new Map<string, number>();
    for (const p of passes)
      trackEnds.set(
        p.track_id,
        Math.max(trackEnds.get(p.track_id) ?? 0, p.ends_at.getTime()),
      );
    for (const [track, ends] of trackEnds)
      blobs.set(
        track,
        plan.done.filter((d) => d.at < ends),
      );
    for (const [track, done] of blobs) {
      if (done.length === 0) continue;
      await sql`
        insert into public.learner_progress (user_id, track_id, store, data, version)
        values (${user.id}, ${track}, 'board', ${sql.json({ json: boardBlob(done) } as never)}, 1)
        on conflict (track_id, store) do update set data = excluded.data`;
    }
    await sql`
      insert into public.learner_progress (user_id, track_id, store, data, version)
      values (${user.id}, ${user.own}, 'streak', ${sql.json({ json: streakBlob(plan.days) } as never)}, 1)
      on conflict (track_id, store) do update set data = excluded.data`;
  }
  return sent;
}
