/**
 * Makes an account DriveRush's super user on a hosted project
 * (`.github/workflows/make-su.yml`, by hand): the one platform role nobody
 * can grant from the site, since only a su grants roles. The account must
 * exist and have confirmed its email (sign up on the site first). Their next
 * sign-in asks them to set up an authenticator app (two-step sign-in), then
 * the console opens.
 *
 *   npx tsx scripts/deploy/make-su.ts --target staging|production --email you@example.com
 *
 * Needs SUPABASE_ACCESS_TOKEN and SUPABASE_DB_PASSWORD; safe to run twice.
 */
import postgres from "postgres";

import { HOSTED, type PoolerRow, sessionPoolerUrl, targetOf } from "./hosted";

function arg(name: string) {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1]?.trim() : undefined;
}

const target = targetOf(arg("--target"));
const email = arg("--email")?.toLowerCase();
const token = process.env.SUPABASE_ACCESS_TOKEN;
const password = process.env.SUPABASE_DB_PASSWORD;

if (!email?.includes("@")) {
  console.log("::error::Give the account's email (--email).");
  process.exit(1);
}
if (!token || !password) {
  console.log(
    "::error::SUPABASE_ACCESS_TOKEN and SUPABASE_DB_PASSWORD are needed.",
  );
  process.exit(1);
}

const ref = HOSTED[target].supabaseRef;
const response = await fetch(
  `https://api.supabase.com/v1/projects/${ref}/config/database/pooler`,
  { headers: { authorization: `Bearer ${token}` } },
);
if (!response.ok) {
  console.log(`::error::Supabase answered ${response.status} for ${ref}.`);
  process.exit(1);
}
const sql = postgres(
  sessionPoolerUrl((await response.json()) as PoolerRow[], password),
  { max: 1, ssl: "require", onnotice: () => {} },
);

try {
  const [user] = await sql<{ id: string; confirmed: boolean }[]>`
    select id, email_confirmed_at is not null as confirmed
    from auth.users where lower(email) = ${email}`;
  if (!user) {
    console.log(
      `::error::No account for ${email} on ${target}: sign up on ${HOSTED[target].origin} first.`,
    );
    process.exitCode = 1;
  } else if (!user.confirmed) {
    console.log(
      `::error::${email} has not confirmed their email on ${target} yet.`,
    );
    process.exitCode = 1;
  } else {
    await sql`
      insert into public.user_roles (user_id, role)
      values (${user.id}, 'driverush_su')
      on conflict do nothing`;
    console.log(
      `${email} is su on ${target}. Sign out and in again: the site asks for an authenticator app, then the console opens.`,
    );
  }
} finally {
  await sql.end();
}
