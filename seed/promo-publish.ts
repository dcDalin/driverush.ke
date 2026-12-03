/**
 * Uploads a promotion fixture and records it (`npm run promo:publish <slug>`):
 * its advertiser, the promotion (switched off), its pictures in promo-media
 * and its places, for staff to check and switch on in the console
 * (Promotions).
 *
 *   npm run promo:publish savanna-tyres             the local stack
 *   npm run promo:publish savanna-tyres -- --live   ...and switch it on now
 *   npm run promo:publish savanna-tyres -- --hosted the hosted project (asks first)
 *
 * The folder is seed/fixtures/promos/<slug>/: promo.json (title, kind,
 * advertiser, colours, weight, the deal, pictures by slot, places) and the
 * pictures it names (paths relative to the folder; heltz-exclusive reuses
 * the heltz livery fixture's art). Files already in the bucket are not sent
 * again.
 *
 * It works as a DriveRush staff member signed in with a password, like
 * `livery:publish`: row level security lets staff write promotions and
 * promo-media, and the database refuses a sixth live exclusive livery
 * (`livery_cap`). Locally that is the demo su (su@driverush.test).
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { assertLocalStack } from "./src/guard";
import { LOCAL_API_URL, signInAs, sql } from "./src/local";
import type { UploadCount } from "./src/media";
import { publishPromo } from "./src/promos";
import { hostedStaff } from "./src/staff-session";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

async function main() {
  const args = process.argv.slice(2);
  const slug = args.find((a) => !a.startsWith("-"));
  const live = args.includes("--live");
  const hosted = args.includes("--hosted");
  if (!slug || args.includes("-h") || args.includes("--help")) {
    console.log("npm run promo:publish <slug> [-- --live] [-- --hosted]");
    return;
  }
  const envFile = join(ROOT, ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const dir = join(ROOT, "seed", "fixtures", "promos", slug);
  if (!existsSync(dir)) throw new Error(`No promotion folder at ${dir}`);

  let staff;
  if (hosted) {
    staff = await hostedStaff(slug);
  } else {
    await assertLocalStack();
    staff = await signInAs("su@driverush.test");
  }

  const count: UploadCount = { uploaded: 0, kept: 0 };
  const promo = await publishPromo(staff, dir, { live, count });
  const site = hosted ? "https://driverush.ke" : "http://localhost:5730";
  console.log(
    [
      `${slug}: ${count.uploaded} files uploaded, ${count.kept} already in Storage.`,
      live
        ? "Switched on: phones see it within a few minutes."
        : `Saved switched off (${promo.id}). Switch it on in the console: ${site}/console/promos`,
      hosted ? "" : `(local stack at ${LOCAL_API_URL})`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
    process.exit();
  });
