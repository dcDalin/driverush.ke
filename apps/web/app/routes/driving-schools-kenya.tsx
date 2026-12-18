/**
 * `/driving-schools-kenya`: what driving schools charge and how to check one is licensed. Only lists a
 * school when its own published page confirms the price.
 */
import { LearnerScene } from "~/components/brand/art/scenes";
import { GuideLayout } from "~/components/brand/guide-layout";
import Body from "~/guides/driving-schools.mdx";
import {
  loadListedSchools,
  loadSchoolProfiles,
} from "~/lib/board/school-catalog.server";
import { PUBLIC_DATA_PAGE_CACHE } from "~/lib/http-cache";
import { schoolPageEntries, schoolTowns } from "~/lib/school-pages";
import { absUrl, breadcrumbLd, graphLd, guideLd, pageMeta } from "~/lib/site";

import type { Route } from "./+types/driving-schools-kenya";

const PATH = "/driving-schools-kenya";
const CHECKED = "2026-11-24";
// What learners search (Search Console, 2026-12-17): "driving school fees in
// Kenya", "how long does driving school take in Kenya", "NTSA approved
// driving schools". The fees are the schools' own, checked in 2026.
const TITLE = "Driving schools in Kenya: 2026 fees and duration";
const DESCRIPTION =
  "What Kenyan driving schools charge in 2026, from their own fee lists, how long a course takes, how to check a school is NTSA approved, what to ask.";

/** Drawn from the schools' own data: the CDN keeps it five minutes. */
export function headers() {
  return { "Cache-Control": PUBLIC_DATA_PAGE_CACHE };
}

/**
 * Every school page for the list: the researched ones, then the schools on
 * DriveRush fully set up (`lib/school-pages.ts`). A school on DriveRush shows
 * its logo and tagline.
 */
export async function loader() {
  const [listed, profiles] = await Promise.all([
    loadListedSchools(),
    loadSchoolProfiles(),
  ]);
  const schools = schoolPageEntries(listed).map((entry) => {
    const own =
      entry.listed?.profile ??
      (entry.researched?.schoolSlug
        ? profiles.get(entry.researched.schoolSlug)
        : undefined);
    return {
      slug: entry.slug,
      path: entry.path,
      name: entry.name,
      /** Researched pages lead with the fees we found. */
      fees: entry.researched !== null,
      onDriveRush: Boolean(own),
      logo: own?.logo?.src ?? null,
      line:
        own?.tagline ??
        entry.researched?.locations[0] ??
        (own ? schoolTowns(own).join(", ") : null),
    };
  });
  return { schools };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const schools = loaderData?.schools ?? [];
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Driving schools in Kenya", url: PATH },
      ]),
      guideLd({
        title: TITLE,
        description: DESCRIPTION,
        path: PATH,
        checked: CHECKED,
        published: "2026-11-05",
      }),
      {
        "@type": "ItemList",
        name: "Driving schools in Kenya",
        itemListElement: [
          ...schools.map((school) => ({
            name: school.name,
            url: absUrl(school.path),
          })),
          {
            name: "The Kisumu National Polytechnic",
            url: "https://kisumupoly.ac.ke/wp-content/uploads/2025/07/Driving-TKNP-Brochure-Final.pdf",
          },
          {
            name: "Meru University of Science and Technology",
            url: "https://www.must.ac.ke/driving-school/",
          },
        ].map((school, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: school.name,
          url: school.url,
        })),
      },
    ),
  ];
}

export default function DrivingSchoolsKenya() {
  return (
    <GuideLayout
      art={<LearnerScene />}
      kicker="Guide · Driving schools"
      title={
        <>
          Driving schools in Kenya. <em>What to pay and check.</em>
        </>
      }
      lede="Published prices, how to check a school is licensed, and what to ask before you pay."
      checked={CHECKED}
    >
      <Body />
    </GuideLayout>
  );
}
