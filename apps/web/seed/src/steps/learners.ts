/**
 * The demo learners, each taken to their story's state through the RPCs the
 * dashboard, the learner's account menu and /pass call, signed in as the
 * branch's admin (or the owner) and as the learner (owner, 2026-11-30: a
 * learner joins a school by paying its pass). Only the passing of time is
 * done in SQL: a pass that ran out is back-dated, since nothing else can
 * make it.
 */
import { DEMO_LEARNERS, type LearnerSpec, type Place } from "../data/people";
import { account, note } from "../ledger";
import { must, mustValue, signInAs, sql } from "../local";
import type { SeededSchool } from "./schools";

type Schools = Map<string, SeededSchool>;

function resolve(schools: Schools, place: Place) {
  const [slug, branchName] = place.split("/") as [string, string];
  const school = schools.get(slug);
  const branchId = school?.branches.get(branchName);
  const actor = school?.actorFor.get(branchName);
  if (!school || !branchId || !actor) throw new Error(`Unknown place ${place}`);
  return { school, branchId, actor };
}

async function add(schools: Schools, place: Place, email: string) {
  const { branchId, actor } = resolve(schools, place);
  const client = await signInAs(actor);
  return mustValue(
    `school_add_student ${email} at ${place}`,
    await client.rpc("school_add_student", {
      p_branch_id: branchId,
      p_email: email,
    }),
  );
}

async function asActor(schools: Schools, place: Place) {
  return signInAs(resolve(schools, place).actor);
}

/**
 * Pays for a pass through the school as the learner would: their session
 * starts the checkout, then the payment is settled the way the Paystack
 * webhook does once Paystack says it went through.
 */
async function payThroughSchool(schools: Schools, place: Place, email: string) {
  const { school, branchId } = resolve(schools, place);
  const me = await signInAs(email);
  // Through their invite when they have one (the Join button), else the code.
  const invite = mustValue(
    "my_pass_offers",
    await me.rpc("my_pass_offers"),
  ).find((o) => o.code === school.passCode && !o.linked);
  const started = mustValue(
    `start_pass_checkout ${email} through ${school.passCode}`,
    await me.rpc("start_pass_checkout", {
      p_plan_code: "school_pass",
      ...(invite
        ? { p_link_id: invite.link_id }
        : { p_school_code: school.passCode, p_branch_id: branchId }),
    }),
  );
  const payment = started[0];
  if (!payment) throw new Error(`No checkout for ${email}`);
  await sql`
    select private.settle_payment(${payment.reference}, ${payment.amount_kes},
                                  10.5, '{"seed": true}'::jsonb)`;
}

/**
 * Their pass with this school ran out `daysAgo` days ago (10 by default):
 * the school's track is back-dated (its passes and their revenue schedules
 * together), so it is read-only and the school sees it ended. Over a month
 * ago, they are a past student.
 */
async function expire(
  email: string,
  schools: Schools,
  place: Place,
  daysAgo = 10,
) {
  const { school } = resolve(schools, place);
  await sql`
    with t as (
      select t.id from public.learner_tracks as t
        join auth.users as u on u.id = t.user_id
        join public.schools as s on s.id = t.school_id
       where u.email = ${email} and s.slug = ${school.spec.slug}
    ), moved as (
      update public.learner_subscriptions
         set starts_at = now() - make_interval(days => ${daysAgo + 30}),
             ends_at = now() - make_interval(days => ${daysAgo})
       where track_id in (select id from t)
      returning payment_id
    )
    update public.revenue_schedules
       set starts_at = now() - make_interval(days => ${daysAgo + 30}),
           ends_at = now() - make_interval(days => ${daysAgo})
     where payment_id in (select payment_id from moved)`;
}

/** A pass of their own, given by staff (as for a pass bought on its own). */
async function ownPass(userId: string) {
  await sql`
    insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
    select ${userId}, private.ensure_own_track(${userId}), p.id,
           now() - interval '3 days', now() + interval '27 days', 'grant'
      from public.plans as p where p.code = 'learner_pass'`;
}

async function seedLearner(schools: Schools, spec: LearnerSpec) {
  const { email, name, story } = spec;
  const join = () => account(email, name);

  switch (story.kind) {
    // Invited, then paid: enrolled (an account made before or after the invite).
    case "active":
    case "schoolPass": {
      if (story.joins === "before") await join();
      await add(schools, story.at, email);
      if (story.joins === "after") await join();
      await payThroughSchool(schools, story.at, email);
      return {
        where: story.at,
        state: `paid through the school (${story.joins === "after" ? "signed up after the invite" : "had an account"})`,
        joined: true,
      };
    }
    case "pending":
      await add(schools, story.at, email);
      return { where: story.at, state: "invited, no account", joined: false };
    case "cancelled": {
      const linkId = await add(schools, story.at, email);
      const client = await asActor(schools, story.at);
      must(
        "school_cancel_student_invite",
        await client.rpc("school_cancel_student_invite", { p_link_id: linkId }),
      );
      return {
        where: story.at,
        state: "invite cancelled, no account",
        joined: false,
      };
    }
    case "choosing":
      for (const place of story.at) await add(schools, place, email);
      await join();
      return {
        where: story.at.join(" + "),
        state: "two invites, not paid yet",
        joined: true,
      };
    // Paid two schools: two passes, two tracks, the second in use.
    case "switched": {
      await add(schools, story.from, email);
      await join();
      await payThroughSchool(schools, story.from, email);
      await add(schools, story.to, email);
      await payThroughSchool(schools, story.to, email);
      return {
        where: `${story.from} + ${story.to}`,
        state: "paid two schools, the second in use",
        joined: true,
      };
    }
    case "declined": {
      await add(schools, story.at, email);
      await join();
      await payThroughSchool(schools, story.at, email);
      const linkId = await add(schools, story.declined, email);
      const me = await signInAs(email);
      must(
        "learner_decline_school_link",
        await me.rpc("learner_decline_school_link", { p_link_id: linkId }),
      );
      return {
        where: story.at,
        state: `paid, said no to ${story.declined} (the school sees it waiting)`,
        joined: true,
      };
    }
    case "released": {
      const linkId = await add(schools, story.at, email);
      await join();
      await payThroughSchool(schools, story.at, email);
      const client = await asActor(schools, story.at);
      must(
        "school_release_student",
        await client.rpc("school_release_student", { p_link_id: linkId }),
      );
      return {
        where: story.at,
        state: "released by the school (keeps the pass)",
        joined: true,
      };
    }
    case "moved": {
      const linkId = await add(schools, story.at, email);
      await join();
      await payThroughSchool(schools, story.at, email);
      const slug = story.at.split("/")[0] ?? "";
      const { school, branchId } = resolve(schools, `${slug}/${story.to}`);
      // The new branch may be another admin's: the owner moves them.
      const client = await signInAs(school.spec.owner.email);
      must(
        "school_move_student_branch",
        await client.rpc("school_move_student_branch", {
          p_link_id: linkId,
          p_branch_id: branchId,
        }),
      );
      return {
        where: `${slug}/${story.to}`,
        state: `paid, moved from ${story.at}`,
        joined: true,
      };
    }
    case "expired": {
      await add(schools, story.at, email);
      await join();
      await payThroughSchool(schools, story.at, email);
      await expire(email, schools, story.at);
      return {
        where: story.at,
        state: "school pass ended 10 days ago (view only)",
        joined: true,
      };
    }
    case "renewed": {
      await add(schools, story.at, email);
      await join();
      await payThroughSchool(schools, story.at, email);
      // One pass at a time on a track: the first month ran out yesterday,
      // then they renewed.
      await expire(email, schools, story.at, 1);
      await payThroughSchool(schools, story.at, email);
      return {
        where: story.at,
        state: "paid twice: renewed once the first month ended",
        joined: true,
      };
    }
    case "ownPassLinked": {
      const userId = await join();
      await ownPass(userId);
      await add(schools, story.at, email);
      return {
        where: story.at,
        state: "own pass, invited (sees the pass they have when joining)",
        joined: true,
      };
    }
    case "selfJoined":
      await join();
      await payThroughSchool(schools, story.at, email);
      return {
        where: story.at,
        state: "joined by themselves with the school's code",
        joined: true,
      };
    case "past": {
      await add(schools, story.at, email);
      await join();
      await payThroughSchool(schools, story.at, email);
      await expire(email, schools, story.at, story.daysAgo);
      return {
        where: story.at,
        state: `past student: pass ended ${story.daysAgo} days ago`,
        joined: true,
      };
    }
    case "lapsed": {
      const linkId = await add(schools, story.at, email);
      // Time passing: the invite lapsed long ago and was never sent again.
      await sql`
        update public.school_student_links
           set added_at = now() - make_interval(days => ${story.daysAgo + 30}),
               last_sent_at = now() - make_interval(days => ${story.daysAgo + 30}),
               expires_at = now() - make_interval(days => ${story.daysAgo})
         where id = ${linkId}`;
      return {
        where: story.at,
        state: `invite lapsed ${story.daysAgo} days ago (past)`,
        joined: false,
      };
    }
    case "paid":
      await ownPass(await join());
      return { where: "-", state: "own pass, sponsor cars", joined: true };
    case "free":
      await join();
      return { where: "-", state: "free", joined: true };
  }
}

/** Seeds every learner; returns the ones with an account, with their ordinal. */
export async function seedLearners(schools: Schools) {
  const joined: { spec: LearnerSpec; ordinal: number }[] = [];
  for (const [ordinal, spec] of DEMO_LEARNERS.entries()) {
    const result = await seedLearner(schools, spec);
    note({
      email: spec.email,
      who: "learner",
      where: result.where,
      state: result.state,
    });
    if (result.joined) joined.push({ spec, ordinal });
  }
  return joined;
}
