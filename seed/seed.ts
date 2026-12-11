/**
 * The full demo seed (`npm run db:seed`). Wipes the LOCAL database and fills
 * it: the reference rows, the test fixture (supabase/seeds/local_demo.sql),
 * your own su (SEED_SU_EMAIL), three more schools and ~30 learners in every
 * state, and their progress. See seed/README.md.
 *
 *   npm run db:seed            asks first when run in a terminal
 *   npm run db:seed -- --yes   no question (CI)
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

import { assertLocalStack } from "./src/guard";
import { summary } from "./src/ledger";
import { sql } from "./src/local";
import { seedBigSchools } from "./src/steps/big-schools";
import { seedEconomics } from "./src/steps/economics";
import { seedEvents } from "./src/steps/events";
import { seedFixture } from "./src/steps/fixture";
import { seedHistory } from "./src/steps/history";
import { seedLearners } from "./src/steps/learners";
import { seedMedia } from "./src/steps/media";
import { seedNotifications } from "./src/steps/notifications";
import { seedOwnerSu } from "./src/steps/owner-su";
import { seedProfiles } from "./src/steps/profiles";
import { seedProgress } from "./src/steps/progress";
import { seedPromos } from "./src/steps/promos";
import { resetDatabase } from "./src/steps/reset";
import { seedDealChanges, seedSchools } from "./src/steps/schools";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const HELP = `npm run db:seed [-- options]

Wipes the local Supabase database (127.0.0.1:54722) and fills it with the demo.

  -y, --yes   don't ask before wiping
  -h, --help  this text

SEED_SU_EMAIL / SEED_SU_PASSWORD in .env.local add your own DriveRush su.`;

async function confirm(yes: boolean) {
  if (yes || !process.stdin.isTTY) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(
    "Wipe the local database and seed the demo? (y/N) ",
  );
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

async function step<T>(label: string, run: () => Promise<T>) {
  const started = Date.now();
  const result = await run();
  console.log(`  ${label} (${Date.now() - started} ms)`);
  return result;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("-h") || args.has("--help")) {
    console.log(HELP);
    return;
  }
  const envFile = join(ROOT, ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  await assertLocalStack();
  if (!(await confirm(args.has("-y") || args.has("--yes")))) {
    console.log("Nothing changed.");
    return;
  }

  console.log("Seeding the local database:");
  await step("reset, reference rows", () => resetDatabase(ROOT));
  await step("test fixture (local_demo.sql)", () => seedFixture(ROOT));
  const su = await step("your su", () => seedOwnerSu());
  const schools = await step("schools, branches, admins", () => seedSchools());
  // Profiles first: a school sells passes only once it is public, and
  // learners join schools by paying them (owner, 2026-11-30).
  const media = await step("profiles, liveries, sponsorships", () =>
    seedMedia(ROOT),
  );
  const promos = await step(
    "promotions: two exclusive liveries (Faras, Heltz), an ad",
    () => seedPromos(ROOT),
  );
  const learners = await step("learners", () => seedLearners(schools));
  await step("deals changed since (one not accepted yet)", () =>
    seedDealChanges(schools),
  );
  const rows = await step("progress", () => seedProgress(learners));
  const events = await step("practice (events)", () =>
    seedEvents(ROOT, learners),
  );
  const big = await step("big schools, and one being set up", () =>
    seedBigSchools(),
  );
  // Six months of the past, for the value dashboards (owner, 2026-12-03).
  const history = await step("history: six months of passes and offers", () =>
    seedHistory(ROOT),
  );
  // Every account picks a username at sign-up (owner, 2026-12-04): all of
  // them are made by now.
  // Renewals, how learners came and six months of spend, for Unit
  // economics (owner, 2026-12-10).
  const economics = await step(
    "unit economics: renewals, channels, spend",
    () => seedEconomics(),
  );
  const profiles = await step("profiles: usernames, some private", () =>
    seedProfiles(),
  );
  const bells = await step("notifications: the daily job, preferences", () =>
    seedNotifications(schools),
  );
  // The books: the passes paid above post as they settle; earn what they
  // have used so far, as the nightly job would.
  await step("the books: revenue earned to today", async () => {
    await sql`select private.ledger_recognise(
      (now() at time zone 'Africa/Nairobi')::date)`;
  });

  console.table(summary);
  console.log(
    `${summary.length} people listed, ${schools.size + 2 + big} schools, ${rows} progress rows, ${events} practice events, ` +
      `${media.uploaded} files uploaded (${media.kept} already in Storage, ` +
      `${media.pruned ?? 0} old ones removed). ` +
      `${promos.promos} promotions live. ` +
      `${history.people} learners of the last six months (${history.events} events). ` +
      `${economics.renewed} renewals, ${economics.tagged} learners tagged by channel, ${economics.spend} spend entries. ` +
      `${profiles.onboarded} accounts onboarded (${profiles.private} private). ` +
      `${bells?.all ?? 0} notifications (${bells?.unread ?? 0} unread, ${bells?.queued ?? 0} emails queued). ` +
      "Every demo account's password: driverush-local-1.",
  );
  if (!su)
    console.log("No SEED_SU_EMAIL in .env.local: su@driverush.test is the su.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
    // Snaplet's own connection (seed.config.ts) stays open; nothing else is pending.
    process.exit();
  });
