/**
 * The leaderboards (owner, 2026-12-03). Points are not seeded: the
 * practice events build them through the derive, as on a phone. This step
 * only does what learners do on `/account/settings`: two hide themselves
 * from the boards, and two write the name the boards show.
 */
import { sql } from "../local";

/** Two learners who hide themselves (they keep their points). */
export const HIDDEN = ["cynthia@learner.test", "kevin@learner.test"];
/** Two learners who write their own name. */
export const NAMED: Record<string, string> = {
  "achieng@learner.test": "Achieng the Ace",
  "baraka@learner.test": "Baraka M. (Kilimani)",
};

export async function seedLeaderboards() {
  await sql`
    update public.profiles set leaderboard_visible = false
     where email = any (${HIDDEN}::text[])`;
  for (const [email, name] of Object.entries(NAMED))
    await sql`update public.profiles set display_name = ${name} where email = ${email}`;
  const [row] = await sql<{ listed: number; hidden: number }[]>`
    select count(*) filter (where pr.leaderboard_visible)::int as listed,
           count(*) filter (where not pr.leaderboard_visible)::int as hidden
      from public.learner_points as p
      join public.profiles as pr on pr.id = p.user_id
     where p.total_points > 0`;
  return row ?? { listed: 0, hidden: 0 };
}
