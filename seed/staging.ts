/**
 * The staging seed (`npm run seed:staging`): a small, real-looking set of
 * people and schools on the hosted STAGING project, for trying the app end
 * to end before it reaches production. The demo seed (`npm run db:seed`)
 * only ever runs on the local stack; this one only ever runs on a database
 * marked staging.
 *
 * What it makes, through the app's own functions signed in as each person
 * (so every rule and guard applies), and nothing it does sends an email:
 *
 *   - DriveRush su and admin;
 *   - Staging Driving School: handed over, public (logo, profile, two open
 *     branches), a branch admin, learners invited with an account (they join
 *     by paying, owner 2026-11-30), one invited with no account;
 *   - Staging Second School: handed over, one branch, so one learner can
 *     choose between two schools;
 *   - Staging Setup School: being set up by staff, no owner, an admin held.
 *
 * No bank and no payments: in staging, an owner sends a Paystack TEST bank
 * and staff approve it in the console, then learners join by paying with
 * Paystack's test cards (the real flow: nobody is enrolled by the seed). Run it again at any time: what exists is left as it is.
 * `--remove` takes out everything it made.
 *
 * Safety:
 *   - It refuses any database whose `app.environment` setting is not
 *     `staging`. Set it once on the staging project, in its SQL editor:
 *       alter database postgres set app.environment = 'staging';
 *     Production never has it, so the seed cannot run there by a mixed-up
 *     setting. (`--local` also accepts the local CLI stack, for trying it.)
 *   - Passwords are not the public demo password (the repo is public and
 *     staging is on the internet): STAGING_SEED_PASSWORD, 12+ characters.
 *
 * Settings (in `.env.staging`, never committed, or the shell):
 *   STAGING_SUPABASE_URL          the project's API URL
 *   STAGING_PUBLISHABLE_KEY       its publishable (anon) key
 *   STAGING_SERVICE_ROLE_KEY      its service role key (accounts, the logo)
 *   STAGING_DB_URL                its Postgres connection string
 *   STAGING_SEED_PASSWORD         every staging persona's password
 *   STAGING_EMAIL                 optional: `you@example.test` makes the
 *                                 personas `you+staging-su@example.test`...,
 *                                 so invites and resets reach your inbox;
 *                                 without it they are @staging.driverush.test
 *                                 (no mail is delivered).
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import sharp from "sharp";

import type { Database } from "~/database/types";

import { totpCode } from "../test/support/totp";
import { type UploadCount, uploadLivery, uploadLogos } from "./src/media";

const ROOT = join(import.meta.dirname, "..");

type Client = ReturnType<typeof createClient<Database>>;

const args = new Set(process.argv.slice(2));
const LOCAL = args.has("--local");
const REMOVE = args.has("--remove");

// ── Settings ──────────────────────────────────────────────────────────────

function setting(name: string, fallback?: string) {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`${name} is not set (see seed/staging.ts).`);
  return value;
}

/** `--local` reads the CLI stack's own keys, as the demo seed does. */
async function settings() {
  if (LOCAL) {
    const { execFileSync } = await import("node:child_process");
    const out = execFileSync("npx", ["supabase", "status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const env = new Map(
      out
        .split("\n")
        .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m) => [m[1] ?? "", m[2] ?? ""]),
    );
    return {
      url: env.get("API_URL")!,
      publishableKey: env.get("PUBLISHABLE_KEY") || env.get("ANON_KEY")!,
      serviceRoleKey: env.get("SERVICE_ROLE_KEY")!,
      dbUrl: env.get("DB_URL")!,
      password: setting("STAGING_SEED_PASSWORD", "staging-local-password-1"),
    };
  }
  return {
    url: setting("STAGING_SUPABASE_URL"),
    publishableKey: setting("STAGING_PUBLISHABLE_KEY"),
    serviceRoleKey: setting("STAGING_SERVICE_ROLE_KEY"),
    dbUrl: setting("STAGING_DB_URL"),
    password: setting("STAGING_SEED_PASSWORD"),
  };
}

/** A persona's address: plus-addressed on STAGING_EMAIL, else a .test one. */
function emailFor(who: string) {
  const base = process.env.STAGING_EMAIL;
  if (!base) return `${who}@staging.driverush.test`;
  const [local, domain] = base.split("@");
  if (!local || !domain) throw new Error("STAGING_EMAIL is not an email.");
  return `${local}+staging-${who}@${domain}`;
}

// ── Who and what ──────────────────────────────────────────────────────────

const PEOPLE = {
  su: emailFor("su"),
  admin: emailFor("admin"),
  owner: emailFor("owner"),
  branchAdmin: emailFor("branch-admin"),
  secondOwner: emailFor("second-owner"),
  heldAdmin: emailFor("held-admin"),
  joined1: emailFor("learner-joined-1"),
  joined2: emailFor("learner-joined-2"),
  waiting: emailFor("learner-waiting"),
  saysYes: emailFor("learner-says-yes"),
  chooser: emailFor("learner-chooser"),
};

type SchoolSpec = {
  slug: string;
  name: string;
  owner: string | null;
  branches: { name: string; town: string }[];
  tagline?: string;
  about?: string;
  logo?: string;
  /**
   * The livery it wears, from `seed/fixtures/liveries/<slug>/` (tracked in
   * git): uploaded and published the way staff do it (`livery:publish`),
   * its logos set as the owner's upload does. Real use: a public school has
   * its own colours on the board, not a plain square.
   */
  livery?: string;
};

const SCHOOLS: SchoolSpec[] = [
  {
    slug: "staging-driving-school",
    name: "Staging Driving School",
    owner: PEOPLE.owner,
    branches: [
      { name: "Westlands", town: "Nairobi" },
      { name: "Thika Road", town: "Kiambu" },
    ],
    tagline: "The school staging runs on.",
    about:
      "A school for trying DriveRush before it reaches learners: add students, send a test bank, pay with a test card.",
    // Its logos come with its livery (`dress`), not a plain square.
    livery: "heltz",
  },
  {
    slug: "staging-second-school",
    name: "Staging Second School",
    owner: PEOPLE.secondOwner,
    branches: [{ name: "Mombasa Road", town: "Nairobi" }],
    livery: "topgear",
  },
  {
    slug: "staging-setup-school",
    name: "Staging Setup School",
    owner: null,
    branches: [{ name: "Karen", town: "Nairobi" }],
  },
];

// ── The run ───────────────────────────────────────────────────────────────

async function main() {
  const s = await settings();
  const sql = postgres(s.dbUrl, { max: 1, onnotice: () => {} });
  try {
    await assertStaging(sql);
    const service = createClient<Database>(s.url, s.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    if (REMOVE) {
      await remove(sql, service);
      return;
    }
    await seed(sql, service, s);
  } finally {
    await removeSeedFactors(sql).catch(() => {});
    await sql.end();
  }
}

/** Only a database marked staging (or, with --local, the CLI stack). */
async function assertStaging(sql: postgres.Sql) {
  const [row] = await sql<{ env: string | null; local: boolean }[]>`
    select current_setting('app.environment', true) as env,
           private.is_local_stack() as local`;
  if (row?.env === "staging") return;
  if (LOCAL && row?.local) return;
  throw new Error(
    LOCAL
      ? "--local, but this is not the local CLI stack: refusing."
      : `app.environment is ${JSON.stringify(row?.env ?? null)}, not "staging": refusing. ` +
          "On the staging project only: alter database postgres set app.environment = 'staging';",
  );
}

async function seed(
  sql: postgres.Sql,
  service: Client,
  s: Awaited<ReturnType<typeof settings>>,
) {
  const signIn = signer(s, sql);

  // The course catalog first (the deploy loads it too; a reset empties it).
  const catalog = JSON.parse(
    readFileSync(join(ROOT, "supabase", "catalog", "catalog.json"), "utf8"),
  ) as unknown;
  const synced = await service.rpc("sync_course_catalog", {
    p_catalog: catalog as never,
  });
  if (synced.error) throw new Error(`catalog: ${synced.error.message}`);
  // The notification kinds too, before anything tells anyone.
  const kinds = JSON.parse(
    readFileSync(
      join(ROOT, "supabase", "catalog", "notification-kinds.json"),
      "utf8",
    ),
  ) as unknown;
  const kindsSynced = await service.rpc("sync_notification_kinds", {
    p_kinds: kinds as never,
  });
  if (kindsSynced.error)
    throw new Error(`notification kinds: ${kindsSynced.error.message}`);

  // People who have an account from the start. Learners who join on sign-up
  // get theirs after the school adds them (below).
  for (const email of [
    PEOPLE.su,
    PEOPLE.admin,
    PEOPLE.owner,
    PEOPLE.branchAdmin,
    PEOPLE.secondOwner,
    PEOPLE.saysYes,
  ]) {
    await account(service, email, s.password);
  }
  await sql`
    insert into public.user_roles (user_id, role)
    select u.id, r.role::public.app_role
      from (values (${PEOPLE.su}, 'driverush_su'), (${PEOPLE.admin}, 'driverush_admin'))
           as r(email, role)
      join auth.users as u on u.email = r.email
    on conflict do nothing`;

  const staff = await signIn(PEOPLE.admin);
  const ids = new Map<string, { id: string; branches: Map<string, string> }>();
  for (const spec of SCHOOLS) {
    ids.set(spec.slug, await school(sql, service, staff, spec));
    if (spec.livery)
      await dress(
        sql,
        service,
        await signIn(PEOPLE.su),
        ids.get(spec.slug)!.id,
        spec.livery,
      );
  }
  const live = ids.get("staging-driving-school")!;
  const second = ids.get("staging-second-school")!;
  const setup = ids.get("staging-setup-school")!;

  // Each owner says yes to their school (owner, 2026-11-30: an invite they
  // accept); a second run finds nothing waiting, which is fine.
  const accept = async (email: string, schoolId: string) => {
    const client = await signIn(email);
    const { data: invites } = await client.rpc("my_member_invites");
    const invite = (invites ?? []).find((i) => i.school_id === schoolId);
    if (!invite) return;
    must(
      `school_accept_member_invite ${email}`,
      await client.rpc("school_accept_member_invite", {
        p_invite_id: invite.invite_id,
      }),
    );
  };
  await accept(PEOPLE.owner, live.id);
  await accept(PEOPLE.secondOwner, second.id);

  // A branch admin at the live school; one held while the other is set up.
  await ignoring(
    "school_add_admin",
    staff.rpc("school_add_admin", {
      p_school_id: live.id,
      p_email: PEOPLE.branchAdmin,
      p_branch_ids: [live.branches.get("Westlands")!],
    }),
  );
  await accept(PEOPLE.branchAdmin, live.id);
  // People work for more than one school: the second school invites the
  // live school's branch admin too, and the invite waits for their answer.
  await ignoring(
    "school_add_admin (second school)",
    staff.rpc("school_add_admin", {
      p_school_id: second.id,
      p_email: PEOPLE.branchAdmin,
      p_branch_ids: [[...second.branches.values()][0]!],
    }),
  );
  // And one person runs two schools: the second school's owner is also an
  // admin at the live school (the school switcher's demo).
  await ignoring(
    "school_add_admin (second owner at the live school)",
    staff.rpc("school_add_admin", {
      p_school_id: live.id,
      p_email: PEOPLE.secondOwner,
      p_branch_ids: [live.branches.get("Thika Road")!],
    }),
  );
  await accept(PEOPLE.secondOwner, live.id);
  await ignoring(
    "school_add_admin (held)",
    staff.rpc("school_add_admin", {
      p_school_id: setup.id,
      p_email: PEOPLE.heldAdmin,
      p_branch_ids: [setup.branches.get("Karen")!],
    }),
  );

  // Learners, added by the owners as a school does.
  const owner = await signIn(PEOPLE.owner);
  const secondOwner = await signIn(PEOPLE.secondOwner);
  const westlands = live.branches.get("Westlands")!;
  const thika = live.branches.get("Thika Road")!;
  for (const [email, branch] of [
    [PEOPLE.joined1, westlands],
    [PEOPLE.joined2, thika],
    [PEOPLE.waiting, westlands],
    [PEOPLE.saysYes, thika],
    [PEOPLE.chooser, westlands],
  ] as const) {
    await addStudent(owner, branch, email);
  }
  await addStudent(
    secondOwner,
    second.branches.get("Mombasa Road")!,
    PEOPLE.chooser,
  );
  // They sign up after the school added them; nothing starts by itself
  // (owner, 2026-11-30): each joins by paying, once the school's test bank
  // is live.
  for (const email of [PEOPLE.joined1, PEOPLE.joined2, PEOPLE.chooser]) {
    await account(service, email, s.password);
  }

  // Accounts are required and each picks a name, a username and public or
  // private right after sign-up (owner, 2026-12-04): every staging account
  // is onboarded as `stg_<who>`, public, so it lands straight in the app.
  for (const [key, email] of Object.entries(PEOPLE)) {
    const who = key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    await sql`
      update public.profiles
         set full_name = coalesce(full_name, ${`Staging ${who.replace(/_/g, " ")}`}),
             username = ${`stg_${who}`.slice(0, 20)},
             onboarded_at = now(),
             username_changed_at = now()
       where email = ${email} and username is null`;
  }

  console.table([
    { email: PEOPLE.su, who: "DriveRush su" },
    { email: PEOPLE.admin, who: "DriveRush admin" },
    { email: PEOPLE.owner, who: "owner, Staging Driving School (public)" },
    {
      email: PEOPLE.branchAdmin,
      who: "branch admin, Westlands; the second school's invite waits",
    },
    {
      email: PEOPLE.secondOwner,
      who: "owner, Staging Second School; admin at the live school (two schools)",
    },
    {
      email: PEOPLE.heldAdmin,
      who: "held admin, Staging Setup School (no account)",
    },
    {
      email: PEOPLE.joined1,
      who: "learner, invited (Westlands), pays to join",
    },
    {
      email: PEOPLE.joined2,
      who: "learner, invited (Thika Road), pays to join",
    },
    { email: PEOPLE.waiting, who: "learner, invited, no account" },
    {
      email: PEOPLE.saysYes,
      who: "learner, has an account, invited (Thika Road)",
    },
    { email: PEOPLE.chooser, who: "learner, two schools waiting" },
  ]);
  console.log(
    "Every staging account's password is STAGING_SEED_PASSWORD. No bank or payments: send a Paystack test bank as the owner, approve it as staff, then learners join by paying with a test card.",
  );
}

/** A confirmed account (an existing one is left as it is). */
async function account(service: Client, email: string, password: string) {
  const { error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error && !/already (been )?registered|exists/i.test(error.message)) {
    throw new Error(`createUser ${email}: ${error.message}`);
  }
}

function signer(s: Awaited<ReturnType<typeof settings>>, sql: postgres.Sql) {
  const sessions = new Map<string, Client>();
  return async (email: string) => {
    const known = sessions.get(email);
    if (known) return known;
    const client = createClient<Database>(s.url, s.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password: s.password,
    });
    if (error) throw new Error(`Sign-in as ${email}: ${error.message}`);
    await seedSecondStep(sql, client, data.user.id);
    sessions.set(email, client);
    return client;
  };
}

/** The seed's own authenticator factors, taken out when the run ends. */
const seedFactors: string[] = [];

/**
 * Staff take a second step (owner, 2026-12-06: an authenticator code), or
 * their role does not count. The seed is no person with a phone: for a
 * staff persona it adds a factor of its own on a fresh random secret, gives
 * its code once, and takes the factor out at the end of the run
 * (`removeSeedFactors`), so no secret anyone knows stays on staging. The
 * persona's own authenticator, set up on the site, is left alone.
 */
async function seedSecondStep(
  sql: postgres.Sql,
  client: Client,
  userId: string,
) {
  const [staff] = await sql<{ staff: boolean }[]>`
    select exists (select 1 from public.user_roles
                    where user_id = ${userId}
                      and role in ('driverush_su', 'driverush_admin')) as staff`;
  if (!staff?.staff) return;
  const secret = randomTotpSecret();
  const [factor] = await sql<{ id: string }[]>`
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
    values (gen_random_uuid(), ${userId}, ${`Staging seed ${Date.now()}`}, 'totp', 'verified',
            ${secret}, now(), now())
    returning id`;
  seedFactors.push(factor!.id);
  const { error } = await client.auth.mfa.challengeAndVerify({
    factorId: factor!.id,
    code: totpCode(secret),
  });
  if (error) throw new Error(`Second step: ${error.message}`);
}

async function removeSeedFactors(sql: postgres.Sql) {
  if (seedFactors.length === 0) return;
  await sql`delete from auth.mfa_factors where id = any(${seedFactors}::uuid[])`;
}

function randomTotpSecret() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  return Array.from(randomBytes(32), (b) => alphabet[b % 32] ?? "A").join("");
}

/** A school with its branches (and, for a live one, profile, logo, owner). */
async function school(
  sql: postgres.Sql,
  service: Client,
  staff: Client,
  spec: SchoolSpec,
) {
  const [found] = await sql<{ id: string }[]>`
    select id from public.schools where slug = ${spec.slug}`;
  const id =
    found?.id ??
    must(
      `admin_create_school ${spec.slug}`,
      await staff.rpc("admin_create_school", {
        p_name: spec.name,
        p_slug: spec.slug,
        p_owner_email: "",
      }),
    )!;

  const branches = new Map<string, string>();
  for (const branch of spec.branches) {
    const [have] = await sql<{ id: string }[]>`
      select id from public.school_branches
       where school_id = ${id} and name = ${branch.name}`;
    if (!have) {
      must(
        `school_create_branch ${branch.name}`,
        await staff.rpc("school_create_branch", {
          p_school_id: id,
          p_name: branch.name,
          p_town: branch.town,
        }),
      );
    }
    const [row] = await sql<{ id: string }[]>`
      select id from public.school_branches
       where school_id = ${id} and name = ${branch.name}`;
    branches.set(branch.name, row!.id);
  }

  if (spec.tagline) {
    must(
      `school_update_profile ${spec.slug}`,
      await staff.rpc("school_update_profile", {
        p_school_id: id,
        p_tagline: spec.tagline,
        p_about: spec.about ?? "",
        p_phone: "",
        p_whatsapp: "",
        p_email: "",
        p_website_url: "",
        p_socials: {},
        p_brand_paint: "",
        p_brand_ink: "",
      }),
    );
  }
  if (spec.logo) await logo(sql, service, id, spec.logo);

  const [status] = await sql<{ status: string }[]>`
    select status::text from public.schools where id = ${id}`;
  if (spec.owner && status?.status === "setup") {
    must(
      `admin_hand_over_school ${spec.slug}`,
      await staff.rpc("admin_hand_over_school", {
        p_school_id: id,
        p_owner_email: spec.owner,
      }),
    );
  }
  return { id, branches };
}

/**
 * A school's livery and logos from the tracked fixtures, as in real use: the
 * files go to the school-media bucket (named by content, so a second run
 * sends nothing new), a draft livery is made and published by an su, and
 * the logos are recorded as the owner's upload does. Once per school: a
 * school that already wears a live livery is left as it is.
 */
async function dress(
  sql: postgres.Sql,
  service: Client,
  su: Client,
  schoolId: string,
  fixture: string,
) {
  const [worn] = await sql<{ id: string }[]>`
    select id from public.school_liveries
     where school_id = ${schoolId} and status = 'live'`;
  if (worn) return;
  const dir = join(ROOT, "seed", "fixtures", "liveries", fixture);
  const count: UploadCount = { uploaded: 0, kept: 0 };
  const { row } = await uploadLivery(service, schoolId, dir, count);
  const { data: livery, error } = await service
    .from("school_liveries")
    .insert(row)
    .select("id")
    .single();
  if (error) throw new Error(`livery ${fixture}: ${error.message}`);
  must(
    `admin_publish_livery ${fixture}`,
    await su.rpc("admin_publish_livery", { p_livery_id: livery.id }),
  );
  const mark = (name: string) => {
    const webp = join(dir, `${name}.webp`);
    return existsSync(webp) ? webp : join(dir, `${name}.png`);
  };
  await uploadLogos(
    service,
    schoolId,
    { logo: mark("logo"), logo_mono: mark("logo-mono") },
    count,
  );
  console.log(
    `  ${fixture} livery on ${schoolId}: ${count.uploaded} files sent, ${count.kept} already there`,
  );
}

/** A plain square logo in the school's colour, as the owner's upload makes. */
async function logo(
  sql: postgres.Sql,
  service: Client,
  schoolId: string,
  colour: string,
) {
  const [has] = await sql<{ logo: unknown }[]>`
    select logo from public.school_profiles where school_id = ${schoolId}`;
  if (has?.logo) return;
  const bytes = await sharp({
    create: { width: 512, height: 512, channels: 4, background: colour },
  })
    .webp({ quality: 80 })
    .toBuffer();
  const { createHash } = await import("node:crypto");
  const path = `${schoolId}/logo/${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.webp`;
  const upload = await service.storage
    .from("school-media")
    .upload(path, bytes, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });
  if (upload.error) throw new Error(`logo upload: ${upload.error.message}`);
  const [actor] = await sql<{ id: string }[]>`
    select id from auth.users where email = ${PEOPLE.admin}`;
  must(
    "school_set_logo",
    await service.rpc("school_set_logo", {
      p_school_id: schoolId,
      p_kind: "logo",
      p_ref: { path, width: 512, height: 512 },
      p_actor: actor!.id,
    }),
  );
}

/** Adds a learner; one already added (sent again too soon, or with the school) is fine. */
async function addStudent(owner: Client, branchId: string, email: string) {
  await ignoring(
    `school_add_student ${email}`,
    owner.rpc("school_add_student", { p_branch_id: branchId, p_email: email }),
  );
}

const ALREADY = /already_linked|resend_too_soon|resend_limit|already_owner/;

async function ignoring(
  what: string,
  call: PromiseLike<{ error: { message: string } | null }>,
) {
  const { error } = await call;
  if (error && !ALREADY.test(error.message)) {
    throw new Error(`${what}: ${error.message}`);
  }
}

function must<T>(
  what: string,
  result: { data: T; error: { message: string } | null },
) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

/** Takes out the staging schools (their books with them) and personas. */
async function remove(sql: postgres.Sql, service: Client) {
  const slugs = SCHOOLS.map((s) => s.slug);
  // Their files in school-media first (a school's folder is its id).
  const schools = await sql<{ id: string }[]>`
    select id from public.schools where slug = any(${slugs})`;
  for (const { id } of schools) {
    for (const folder of ["logo", "livery"]) {
      const { data } = await service.storage
        .from("school-media")
        .list(`${id}/${folder}`);
      const paths = (data ?? []).map((f) => `${id}/${folder}/${f.name}`);
      if (paths.length) {
        await service.storage.from("school-media").remove(paths);
      }
    }
  }
  const gone =
    await sql`delete from public.schools where slug = any(${slugs}) returning slug`;
  const emails = Object.values(PEOPLE);
  const users = await sql<{ id: string; email: string }[]>`
    select id, email from auth.users where email = any(${emails})`;
  for (const user of users) {
    const { error } = await service.auth.admin.deleteUser(user.id);
    if (error) throw new Error(`deleteUser ${user.email}: ${error.message}`);
  }
  console.log(
    `Removed ${gone.length} staging schools and ${users.length} accounts.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
