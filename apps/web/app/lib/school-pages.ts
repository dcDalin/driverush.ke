/**
 * Every driving school with its own page under `/driving-schools-kenya`
 * (owner, 2026-12-16): the schools we researched from their own sites
 * (`driving-school-pages.ts`, fees with sources) and the schools on DriveRush
 * that are fully set up (`private.school_has_public_page`: public, taking
 * payments, the deal accepted, a livery live), which get a page of their own
 * the moment they are, with their profile, branches and cars. A school that
 * is both keeps one page: the researched one, with its cars added.
 *
 * Plain functions, no server code: the route, the guide's list, the sitemap
 * and `/llms.txt` share one reading.
 */
import type { FleetLivery } from "~/lib/board/fleet";
import {
  DRIVING_SCHOOL_PAGES,
  DRIVING_SCHOOLS_PATH,
  type DrivingSchoolPage,
} from "~/lib/driving-school-pages";
import type { PublicSchool } from "~/lib/school/public-profile";

/** A school on DriveRush that is fully set up, as `board_schools()` gives it. */
export type ListedSchool = {
  /** Its slug in Supabase. */
  slug: string;
  name: string;
  profile: PublicSchool;
  /** Its live livery. */
  livery: FleetLivery;
};

export type SchoolPageEntry = {
  /** The page's own slug, under `/driving-schools-kenya`. */
  slug: string;
  path: string;
  name: string;
  /** What we found on the school's own site, when we researched it. */
  researched: DrivingSchoolPage | null;
  /** The school on DriveRush, while it is fully set up. */
  listed: ListedSchool | null;
};

/** "Acini Driving School" → "acini-driving-school". */
export function nameSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * The page slug of a school on DriveRush with no researched page: its name,
 * or its name and its DriveRush slug when a researched page of another
 * school already has that name.
 */
function listedSlug(school: ListedSchool): string {
  const slug = nameSlug(school.name) || school.slug;
  const taken = DRIVING_SCHOOL_PAGES.some(
    (page) => page.slug === slug && page.schoolSlug !== school.slug,
  );
  return taken ? `${slug}-${school.slug}` : slug;
}

/**
 * Every school page: the researched ones in their order (with the school's
 * DriveRush side while it is fully set up), then the other fully set-up
 * schools by name.
 */
export function schoolPageEntries(
  listed: readonly ListedSchool[],
): SchoolPageEntry[] {
  const bySlug = new Map(listed.map((school) => [school.slug, school]));
  const researched = DRIVING_SCHOOL_PAGES.map((page) => ({
    slug: page.slug,
    path: page.path,
    name: page.name,
    researched: page,
    listed: page.schoolSlug ? (bySlug.get(page.schoolSlug) ?? null) : null,
  }));
  const covered = new Set(
    DRIVING_SCHOOL_PAGES.flatMap((page) =>
      page.schoolSlug ? [page.schoolSlug] : [],
    ),
  );
  const own = listed
    .filter((school) => !covered.has(school.slug))
    .map((school) => {
      const slug = listedSlug(school);
      return {
        slug,
        path: `${DRIVING_SCHOOLS_PATH}/${slug}`,
        name: school.name,
        researched: null,
        listed: school,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...researched, ...own];
}

export function schoolPageBySlug(
  slug: string | undefined,
  listed: readonly ListedSchool[],
): SchoolPageEntry | undefined {
  return schoolPageEntries(listed).find((entry) => entry.slug === slug);
}

/** The towns a school's open branches are in, each once, in branch order. */
export function schoolTowns(school: PublicSchool): string[] {
  return [...new Set(school.branches.flatMap((b) => (b.town ? [b.town] : [])))];
}

/** "Nairobi", "Eldoret and Kisumu", "Eldoret, Kisumu and Nakuru". */
export function townList(towns: readonly string[]): string {
  if (towns.length <= 1) return towns[0] ?? "Kenya";
  return `${towns.slice(0, -1).join(", ")} and ${towns.at(-1)}`;
}

/** Cut to `max` letters at a word, with an ellipsis when cut. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).replace(/[,;:.\s]+$/, "")}…`;
}

/**
 * The search title of a fully set-up school's own page, held to 60 letters
 * like the researched ones (`title-lengths.test.ts`).
 */
export function listedTitle(school: ListedSchool): string {
  const towns = schoolTowns(school.profile);
  const options = [
    `${school.name}, ${townList(towns)}: branches and cars`,
    `${school.name}: branches, contacts and cars`,
    `${school.name}: branches and contacts`,
    school.name,
  ];
  return clip(options.find((title) => title.length <= 60) ?? school.name, 60);
}

/** Its search description, held to 155 letters. */
export function listedDescription(school: ListedSchool): string {
  const towns = townList(schoolTowns(school.profile));
  const own = school.profile.tagline ?? school.profile.about[0] ?? null;
  const facts = `${school.name} in ${towns}: branches, hours and contacts, and its cars on our Model Town Board.`;
  return clip(own ? `${own.replace(/[.!\s]*$/, ".")} ${facts}` : facts, 155);
}
