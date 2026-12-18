/**
 * Six months of the past, so the value dashboards have something to show
 * (owner, 2026-12-03): the school overview's new students and money, the
 * Branches comparison, Reports for past months, and the console's Growth
 * page (the funnel, offers by surface, buyers by channel, money by month).
 *
 * Time cannot pass in a seed, and settling a payment dates it now, so the
 * past is written as it would have been left: each payment as Paystack
 * settled it on its day (its books post on that day, `payments_post_to_ledger`),
 * its pass from that day (its revenue schedule with it), the invite and the
 * enrolment that day, and the account a few days before. Practice and
 * offers go through the phone's insert (`private.ingest_learner_events`)
 * at the time they happened. Nothing here notifies anyone.
 *
 *   school learners   per school (`HISTORY_SCHOOLS`), invited (or with a
 *                     class, or its code), paid, practised a little or a lot
 *   own passes        DriveRush's pass, a third through a friend's link
 *   free learners     signed up, practised, met offers; some opened
 *                     Paystack's checkout and never paid
 *
 * The big schools' students are spread too: their current students joined
 * over the last eight weeks, not all on the day of the seed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  FREE_LEARNERS,
  HISTORY_SCHOOLS,
  HISTORY_SURFACES,
  historyBranch,
  historyName,
  historySessions,
  historySource,
  joinedDaysAgo,
  OWN_PASSES,
  PASS_DAYS,
  REFERRED_EVERY,
} from "../data/history";
import { account, note } from "../ledger";
import { sql } from "../local";

const DAY = 86_400_000;

type BoardLevel = { id: string; kind: string; challenge: string | null };
type Event = Record<string, unknown> & { at: number };

type Lesson = {
  id: string;
  roadTest?: string;
  blocks: { id: string; hash: string; scored: boolean }[];
};

function catalog(root: string) {
  const c = JSON.parse(
    readFileSync(join(root, "../../supabase/catalog/catalog.json"), "utf8"),
  ) as {
    levels: {
      id: string;
      course: string;
      kind: string;
      position: number;
      challenge: string | null;
      retired?: string;
    }[];
    blocks?: {
      level: string;
      id: string;
      position: number;
      hash: string;
      scored: boolean;
      retired?: string;
    }[];
  };
  const live = c.levels
    .filter((l) => !l.retired)
    .sort((a, b) => a.position - b.position);
  // The theory course's own: board lessons are kind "lesson" too.
  const theory = live.filter(
    (l) =>
      l.course === "theory" && (l.kind === "lesson" || l.kind === "road_test"),
  );
  return {
    board: live.filter(
      (l) => l.course === "board" && l.kind !== "mock",
    ) as BoardLevel[],
    lessons: theory
      .filter((l) => l.kind === "lesson")
      .map((l): Lesson => ({
        id: l.id,
        roadTest: ((next) =>
          next?.kind === "road_test" ? next.id : undefined)(
          theory[theory.indexOf(l) + 1],
        ),
        blocks: (c.blocks ?? [])
          .filter((b) => b.level === l.id && !b.retired)
          .sort((a, b) => a.position - b.position)
          .map(({ id, hash, scored }) => ({ id, hash, scored })),
      })),
  };
}

/** One go at a theory lesson, block by block, as the phone sends it. */
function lessonEvents(k: number, lesson: Lesson, at: number): Event[] {
  const attempt = crypto.randomUUID();
  const events: Event[] = [
    event("level_started", at, {
      level: lesson.id,
      payload: { kind: "lesson", attempt },
    }),
  ];
  const scores: number[] = [];
  lesson.blocks.forEach((block, i) => {
    const right = (k * 3 + i) % 5 !== 0;
    const score = !block.scored || right ? 100 : 50;
    if (block.scored) scores.push(score);
    events.push(
      event("block_answered", at + (i + 1) * 25_000, {
        level: lesson.id,
        payload: {
          attempt,
          block: block.id,
          hash: block.hash,
          score,
          tries: score === 100 ? 1 : 2,
          revealed: false,
          seconds: 25,
        },
      }),
    );
  });
  const score = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : 100;
  const end = at + (lesson.blocks.length + 2) * 25_000;
  events.push(
    event("level_completed", end, {
      level: lesson.id,
      payload: {
        kind: "lesson",
        attempt,
        score,
        stars: score >= 90 ? 3 : score >= 70 ? 2 : 1,
      },
    }),
  );
  if (lesson.roadTest && k % 3 !== 0) {
    events.push(
      event("level_completed", end + 240_000, {
        level: lesson.roadTest,
        payload: { kind: "road_test", right: 7, total: 8 },
      }),
    );
  }
  return events;
}

/** The writes a settled payment leaves, dated `at` (see the file's comment). */
async function defineHelpers() {
  await sql`
    create or replace function pg_temp.history_school_pass(
      p_user uuid, p_school uuid, p_branch uuid, p_at timestamptz, p_source text)
    returns uuid
    language plpgsql
    as $$
    declare
      v_owner uuid;
      v_link uuid;
      v_pay uuid;
      v_plan uuid;
      v_price integer;
      v_share integer;
      v_percent integer;
      v_fee integer := 0;
      v_cover integer := 0;
      v_track uuid;
      v_email extensions.citext;
    begin
      select user_id into v_owner from public.school_members where school_id = p_school and role = 'owner';
      select price_kes into v_price from public.school_payment_settings where school_id = p_school;
      v_percent := private.deal_percent(p_school);
      v_share := private.deal_cut_kes(p_school, v_price);
      -- Joined by themselves (owner, 2026-12-05): the self-enrolment fee on
      -- top, DriveRush's less the part left with the school.
      if p_source = 'school_code' then
        v_fee := private.self_enrol_fee();
        v_cover := private.self_enrol_cover();
      end if;
      select id into v_plan from public.plans where code = 'school_pass';
      select email into v_email from auth.users where id = p_user;
      update auth.users set created_at = p_at - interval '3 days' where id = p_user;
      if p_source <> 'school_code' then
        insert into public.school_student_links (school_id, branch_id, email, added_by, added_at, source,
                                                 expires_at, last_sent_at)
        values (p_school, p_branch, v_email, v_owner, p_at - interval '2 days', p_source::public.enrolment_source,
                p_at + interval '5 days', p_at - interval '2 days')
        returning id into v_link;
      end if;
      insert into public.payments (payer_user_id, school_id, branch_id, plan_id, amount_kes,
                                   driverush_share_kes, school_share_kes, self_enrol_fee_kes,
                                   self_enrol_cover_kes, deal_percent, fee_kes, provider, provider_ref,
                                   status, raw, created_at, settled_at)
      values (p_user, p_school, p_branch, v_plan, v_price + v_fee, v_share + v_fee - v_cover,
              v_price - v_share + v_cover, v_fee, v_cover, v_percent,
              round((v_price + v_fee) * 0.015, 2), 'paystack', 'dr_hist_' || replace(gen_random_uuid()::text, '-', ''),
              'succeeded', '{"seed": "history"}'::jsonb, p_at - interval '4 minutes', p_at)
      returning id into v_pay;
      insert into public.learner_tracks (user_id, school_id, copied_from)
      values (p_user, p_school, private.ensure_own_track(p_user))
      returning id into v_track;
      insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source, payment_id)
      values (p_user, v_track, v_plan, p_at, p_at + interval '1 month', 'payment', v_pay);
      if v_link is null then
        insert into public.school_student_links (school_id, branch_id, email, user_id, status, starts_at,
                                                 source, added_at)
        values (p_school, p_branch, v_email, p_user, 'active', p_at, 'school_code', p_at);
      else
        perform private.activate_link(v_link, p_user);
        update public.school_student_links set starts_at = p_at where id = v_link;
      end if;
      return v_track;
    end;
    $$`;
  await sql`
    create or replace function pg_temp.history_own_pass(p_user uuid, p_at timestamptz, p_by uuid)
    returns uuid
    language plpgsql
    as $$
    declare
      v_pay uuid;
      v_plan public.plans;
    begin
      select * into v_plan from public.plans where code = 'learner_pass';
      update auth.users set created_at = p_at - interval '5 days' where id = p_user;
      if p_by is not null then
        update public.profiles set referred_by = p_by, referred_at = p_at - interval '5 days' where id = p_user;
      end if;
      insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, fee_kes,
                                   provider, provider_ref, status, raw, created_at, settled_at)
      values (p_user, v_plan.id, v_plan.price_kes, v_plan.price_kes, round(v_plan.price_kes * 0.015, 2),
              'paystack', 'dr_hist_' || replace(gen_random_uuid()::text, '-', ''), 'succeeded',
              '{"seed": "history"}'::jsonb, p_at - interval '6 minutes', p_at)
      returning id into v_pay;
      insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source, payment_id)
      values (p_user, private.ensure_own_track(p_user), v_plan.id, p_at, p_at + v_plan.period, 'payment', v_pay);
      return private.ensure_own_track(p_user);
    end;
    $$`;
}

/** Sends one learner's events as their phone would have, at the time of the last. */
async function ingest(userId: string, events: Event[]) {
  if (events.length === 0) return 0;
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const sent = new Date(sorted.at(-1)!.at + 60_000);
  const [answer] = await sql<
    { r: { accepted: string[]; rejected: { id: string; reason: string }[] } }[]
  >`select private.ingest_learner_events(${userId}, ${sent}, ${sql.json(sorted as never)}, ${sent}, false) as r`;
  const rejected = answer?.r.rejected ?? [];
  if (rejected.length > 0)
    throw new Error(
      `history ${userId}: ${rejected.length} events refused (${rejected[0]?.reason})`,
    );
  return answer?.r.accepted.length ?? 0;
}

const event = (
  kind: string,
  at: number,
  fields: Record<string, unknown> = {},
): Event => ({
  id: crypto.randomUUID(),
  kind,
  at,
  track: null,
  ...fields,
});

/**
 * Practice from `from` for `sessions` sessions, every few days while the
 * pass runs (and never after now): board levels in course order on
 * `track` (three a session, eight for a keen learner), board minutes, and
 * every other session a theory lesson on the own track, block by block.
 */
function practice(
  k: number,
  from: number,
  until: number,
  sessions: number,
  track: string | null,
  levels: ReturnType<typeof catalog>,
) {
  const events: Event[] = [];
  let next = 0;
  let lesson = 0;
  for (let s = 0; s < sessions; s += 1) {
    const at = from + DAY * (1 + s * (2 + (k % 3))) + 3_600_000 * (8 + (k % 9));
    if (at >= until || at >= Date.now() - 60_000) break;
    events.push(
      event("practice_time", at, {
        track,
        payload: {
          surface: "board",
          seconds: 600 + ((k * 137 + s * 61) % 1200),
        },
      }),
    );
    // Keen learners (many sessions) do more a session, and get ready.
    const perSession = sessions >= 9 ? 8 : 3;
    for (
      let i = 0;
      i < perSession && next < levels.board.length;
      i += 1, next += 1
    ) {
      const level = levels.board[next]!;
      const when = at + (i + 1) * 120_000;
      events.push(
        level.kind === "drive" && level.challenge
          ? event("task_attempt", when, {
              track,
              challenge: level.challenge,
              payload: {
                context: "level",
                outcome: "passed",
                stars: sessions >= 9 ? 3 : 2 + ((k + next) % 2),
                score: 700 + ((k * 31 + next) % 300),
                ms: 45_000,
              },
            })
          : event("level_completed", when, { track, level: level.id }),
      );
    }
    if (s % 2 === 1 && lesson < levels.lessons.length) {
      events.push(...lessonEvents(k, levels.lessons[lesson]!, at + 900_000));
      lesson += 1;
    }
  }
  return events;
}

export async function seedHistory(root: string) {
  const levels = catalog(root);
  await defineHelpers();
  const now = Date.now();
  let people = 0;
  let sent = 0;

  // Learners who joined each school.
  for (const [salt, school] of HISTORY_SCHOOLS.entries()) {
    const [row] = await sql<{ id: string; branches: string[] }[]>`
      select s.id, array_agg(b.id order by b.name) as branches
        from public.schools as s
        join public.school_branches as b on b.school_id = s.id and b.is_active
       where s.slug = ${school.slug}
       group by s.id`;
    if (!row) continue;
    for (let k = 0; k < school.learners; k += 1) {
      const who = historyName(k, salt + 11);
      const email = `${who.first.toLowerCase()}.${school.slug}${k + 1}@history.test`;
      const userId = await account(email, who.name);
      const at =
        now - DAY * joinedDaysAgo(k, school.learners) - 3_600_000 * (k % 7);
      const branch = row.branches[historyBranch(k, row.branches.length)]!;
      const [{ track } = { track: "" }] = await sql<{ track: string }[]>`
        select pg_temp.history_school_pass(${userId}, ${row.id}, ${branch}, ${new Date(at)}, ${historySource(k)}) as track`;
      sent += await ingest(
        userId,
        practice(
          k,
          at,
          at + PASS_DAYS * DAY,
          historySessions(k),
          track,
          levels,
        ),
      );
      people += 1;
    }
  }

  // DriveRush's own pass; a third came through a friend's invite.
  const inviters = await sql<{ id: string }[]>`
    select u.id from auth.users as u
     where u.email in ('amina@learner.test', 'dan@learner.test', 'edwin@learner.test', 'grace@learner.test')
     order by u.email`;
  for (let k = 0; k < OWN_PASSES; k += 1) {
    const who = historyName(k, 29);
    const email = `${who.first.toLowerCase()}.own${k + 1}@history.test`;
    const userId = await account(email, who.name);
    const at = now - DAY * joinedDaysAgo(k, OWN_PASSES) - 3_600_000 * (k % 5);
    const by =
      k % REFERRED_EVERY === 1 && inviters.length > 0
        ? inviters[k % inviters.length]!.id
        : null;
    await sql`select pg_temp.history_own_pass(${userId}, ${new Date(at)}, ${by})`;
    const surface = HISTORY_SURFACES[k % 4]!;
    sent += await ingest(userId, [
      ...practice(k, at - 5 * DAY, at, 2, null, levels),
      event("offer_shown", at - DAY * (1 + (k % 3)), { payload: { surface } }),
      event("paywall_seen", at - DAY * (1 + (k % 3)) + 1000, {
        payload: { surface: surface === "lesson_wall" ? "lesson" : "board" },
      }),
      ...practice(
        k,
        at,
        at + PASS_DAYS * DAY,
        historySessions(k),
        null,
        levels,
      ),
    ]);
    people += 1;
  }

  // Signed up in the last 90 days and did not pay: some practised, most met
  // an offer, some opened Paystack's checkout and left it.
  for (let k = 0; k < FREE_LEARNERS; k += 1) {
    const who = historyName(k, 41);
    const email = `${who.first.toLowerCase()}.free${k + 1}@history.test`;
    const userId = await account(email, who.name);
    const at =
      now - DAY * joinedDaysAgo(k, FREE_LEARNERS, 90) - 3_600_000 * (k % 11);
    await sql`update auth.users set created_at = ${new Date(at)} where id = ${userId}`;
    await sql`select private.ensure_own_track(${userId})`;
    const events = practice(k, at, now, historySessions(k) % 4, null, levels);
    if (k % 10 < 7 && events.length > 0) {
      const seen = Math.min(events.at(-1)!.at + 60_000, now - 3_600_000);
      events.push(
        event("offer_shown", seen, {
          payload: { surface: HISTORY_SURFACES[k % HISTORY_SURFACES.length] },
        }),
      );
      // A quarter opened Paystack's checkout; one in ten of them failed.
      if (k % 4 === 0) {
        await sql`
          insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, provider,
                                       provider_ref, status, raw, created_at)
          select ${userId}, p.id, p.price_kes, p.price_kes, 'paystack',
                 'dr_hist_' || replace(gen_random_uuid()::text, '-', ''),
                 ${k % 8 === 0 ? "failed" : "pending"}::public.payment_status, '{"seed": "history"}'::jsonb,
                 ${new Date(seen + 120_000)}
            from public.plans as p where p.code = 'learner_pass'`;
      }
    }
    sent += await ingest(userId, events);
    people += 1;
  }

  // The big schools' current students joined over the last eight weeks
  // (the seed enrolled them all today), their accounts a few days before.
  await sql`
    with cur as (
      select s.id, row_number() over (order by s.id) as n
        from public.learner_subscriptions as s
        join public.learner_tracks as t on t.id = s.track_id
        join public.schools as sc on sc.id = t.school_id
       where sc.slug in ('kenya-driving-academy', 'rocky-driving-school') and s.ends_at > now()
    )
    update public.learner_subscriptions as s
       set starts_at = now() - make_interval(days => (cur.n * 7 % 27)::int + 1),
           ends_at = now() - make_interval(days => (cur.n * 7 % 27)::int + 1) + interval '1 month'
      from cur where s.id = cur.id`;
  await sql`
    with first as (
      select t.user_id, t.school_id, min(s.starts_at) as at
        from public.learner_subscriptions as s
        join public.learner_tracks as t on t.id = s.track_id
        join public.schools as sc on sc.id = t.school_id
       where sc.slug in ('kenya-driving-academy', 'rocky-driving-school')
       group by t.user_id, t.school_id
    ), moved as (
      update public.school_student_links as l
         set starts_at = f.at, added_at = least(l.added_at, f.at - interval '2 days')
        from first as f
       where l.user_id = f.user_id and l.school_id = f.school_id and l.status = 'active'
      returning l.user_id, f.at
    )
    update auth.users as u set created_at = least(u.created_at, m.at - interval '3 days')
      from moved as m where u.id = m.user_id`;

  note({
    email: "*@history.test",
    who: "history learners",
    where: HISTORY_SCHOOLS.map((s) => s.slug).join(", "),
    state: `${people} over 6 months: joined schools, own passes (a third by a friend), free ones who met offers`,
  });
  return { people, events: sent };
}
