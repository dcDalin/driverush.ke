/**
 * Every account onboarded (owner, 2026-12-04: accounts are required, and
 * each person picks a name, a username and public or private right after
 * sign-up). Accounts are made in several steps, so this runs once they all
 * exist: each without a username gets one from their name (or email), kept
 * to the rule (`private.username_problem`) and unique, and a few learners
 * make their profile private, about one in seven as in real use (the
 * leaderboards mask them). The fixture's
 * own personas already have theirs (local_demo.sql), and Gift is left
 * before onboarding so `/welcome` has someone to ask.
 */
import { sql } from "../local";

/** Signed up, not onboarded yet (local_demo.sql). */
export const NOT_ONBOARDED = ["gift@learner.test"];
/** Learners whose profile is private (shown masked to other learners). */
export const PRIVATE = ["cynthia@learner.test", "kevin@learner.test"];

/**
 * As in real use, some learners keep their profile private: the two above
 * and about one in seven of the rest, picked by their email so every seed
 * picks the same ones. Owners, admins and staff stay public.
 */
export function seedsPrivate(email: string) {
  if (PRIVATE.includes(email)) return true;
  if (!/@(learner|history)\.test$/.test(email)) return false;
  let hash = 0;
  for (const c of email) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return hash % 7 === 0;
}

/** A username from a name: lower case, a-z 0-9 and _, 3 to 16 long. */
export function usernameBase(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 16)
    .replace(/_+$/, "");
  return /[a-z]/.test(base) && base.length >= 3 ? base : `learner_${base}`;
}

export async function seedProfiles() {
  const people = await sql<
    { id: string; email: string; full_name: string | null }[]
  >`
    select id, email::text as email, full_name from public.profiles
     where username is null and not (email = any (${NOT_ONBOARDED}::text[]))
     order by created_at, email`;
  const taken = new Set(
    (
      await sql<{ username: string }[]>`
        select username::text from public.profiles where username is not null`
    ).map((row) => row.username),
  );

  for (const person of people) {
    const name =
      person.full_name?.trim() ||
      person.email.split("@")[0]!.replace(/[._-]+/g, " ");
    const base = usernameBase(name);
    let username = base;
    for (let n = 2; ; n += 1) {
      const [check] = await sql<{ problem: string | null }[]>`
        select private.username_problem(${username}) as problem`;
      if (!check?.problem && !taken.has(username)) break;
      username = `${base.slice(0, 17)}${n}`;
    }
    taken.add(username);
    await sql`
      update public.profiles
         set full_name = coalesce(full_name, ${name}),
             username = ${username},
             is_private = ${seedsPrivate(person.email)},
             onboarded_at = coalesce(onboarded_at, created_at),
             username_changed_at = created_at
       where id = ${person.id}`;
  }

  const [row] = await sql<{ onboarded: number; private: number }[]>`
    select count(*) filter (where onboarded_at is not null)::int as onboarded,
           count(*) filter (where is_private)::int as private
      from public.profiles`;
  return row ?? { onboarded: 0, private: 0 };
}
