/**
 * The promotion fixtures (seed/fixtures/promos/), published and switched on
 * by the su the way `npm run promo:publish <slug> -- --live` does: Faras's
 * exclusive livery (a premium client, owner 2026-12-04), the heltz school's
 * exclusive livery and the made-up Savanna Tyres ad.
 * Folders of promotions the last seed made (a reset gives new ids) are
 * removed from promo-media first.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { signInAs, sql } from "../local";
import type { UploadCount } from "../media";
import { pruneOrphanPromoFolders, publishPromo } from "../promos";

export async function seedPromos(root: string) {
  const su = await signInAs("su@driverush.test");
  const count: UploadCount = { uploaded: 0, kept: 0, pruned: 0 };
  const ids = await sql<{ id: string }[]>`select id from public.promos`;
  count.pruned = await pruneOrphanPromoFolders(
    su,
    new Set(ids.map((r) => r.id)),
  );
  const base = join(root, "seed", "fixtures", "promos");
  const slugs = readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const slug of slugs) {
    await publishPromo(su, join(base, slug), { live: true, count });
  }
  return { ...count, promos: slugs.length };
}
