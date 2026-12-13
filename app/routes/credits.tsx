/**
 * `/credits`: who made the models, pictures and code DriveRush draws with,
 * and their licences (CC BY and MIT ask for this). Keep it in step with
 * `docs/asset-rights.md`.
 */
import { GuideLayout } from "~/components/brand/guide-layout";
import Body from "~/guides/credits.mdx";
import { breadcrumbLd, graphLd, guideLd, pageMeta } from "~/lib/site";

import type { Route } from "./+types/credits";

const PATH = "/credits";
const CHECKED = "2026-12-03";
const TITLE = "Credits: the free models and pictures DriveRush uses";
const DESCRIPTION =
  "The free 3D cars, people, animals, skies and surfaces in DriveRush's lessons and on the Model Town Board, who made them, and their licences.";

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH }),
    // Linked from every page's footer for the licences, but nothing to
    // search for: kept out of the index and the sitemap (audit, 2026-12-13).
    { name: "robots", content: "noindex, follow" },
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Credits", url: PATH },
      ]),
      guideLd({
        title: TITLE,
        description: DESCRIPTION,
        path: PATH,
        checked: CHECKED,
        published: "2026-12-03",
      }),
    ),
  ];
}

export default function Credits() {
  return (
    <GuideLayout
      kicker="Credits"
      title={
        <>
          Credits. <em>Thank you.</em>
        </>
      }
      lede="The free models, pictures and code our scenes are made from, and who made them."
      checked={CHECKED}
      dateLabel="Updated"
    >
      <Body />
    </GuideLayout>
  );
}
