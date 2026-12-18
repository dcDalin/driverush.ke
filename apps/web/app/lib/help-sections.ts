/**
 * The help centre for driving schools (`/help`): its sections in order, who
 * an article is for, and which guide the dashboard's Help button opens on
 * each page. Safe in the browser (no MDX here); the articles themselves are
 * `app/help/<slug>.mdx`, listed on the server by `help.ts`.
 *
 * Keep the guides in step with the dashboard: a change to a school page,
 * its buttons or its rules changes the guide that `HELP_FOR_PAGE` names
 * (`docs/help-centre.md`).
 */

import { HELP_PATH } from "~shared/help-path.ts";

export { HELP_PATH } from "~shared/help-path.ts";

export const HELP_SECTIONS = [
  {
    id: "start",
    title: "Getting started",
    blurb: "Take over your school, sign in and find your way around.",
  },
  {
    id: "students",
    title: "Students",
    blurb: "Add learners, follow their invites and their progress.",
  },
  {
    id: "money",
    title: "Passes and money",
    blurb: "Your bank, your price, your code and how you are paid.",
  },
  {
    id: "team",
    title: "Team and branches",
    blurb: "Admins, branches and who can do what.",
  },
  {
    id: "profile",
    title: "Your school on DriveRush",
    blurb: "Your public page, your logo and your cars on the board.",
  },
  {
    id: "learners",
    title: "Helping your students",
    blurb: "What your students see, so you can talk them through it.",
  },
  {
    id: "fixes",
    title: "When something is wrong",
    blurb: "Quick answers to the problems schools ask us about most.",
  },
] as const;

export type HelpSectionId = (typeof HELP_SECTIONS)[number]["id"];

/**
 * Who can do what an article describes: the owner only, or the owner and
 * the school's admins.
 */
export type HelpRole = "owner" | "team";

export const HELP_ROLE_LABEL: Record<HelpRole, string> = {
  owner: "School owner",
  team: "Owner and admins",
};

/** The article's address. */
export const helpPath = (slug: string) => `${HELP_PATH}/${slug}`;

/**
 * The guide for each page of a school's dashboard, by the path after
 * `/school/<id>`: the most specific match wins. The Help button in the
 * dashboard's top bar opens it; a page with none opens the help centre.
 */
export const HELP_FOR_PAGE: readonly (readonly [RegExp, string])[] = [
  [/^\/students\/add-many/, "add-many-students"],
  [/^\/students\/add/, "add-a-student"],
  [/^\/students\/[^/]+\/move/, "move-or-release-a-student"],
  [/^\/students\/[^/]+\/release/, "move-or-release-a-student"],
  [/^\/students\/[^/]+\/withdraw/, "invites-and-statuses"],
  [/^\/students\/[^/]+/, "follow-a-students-progress"],
  [/^\/students/, "your-students-list"],
  [/^\/theory/, "theory-scores"],
  [/^\/reports/, "monthly-reports"],
  [/^\/invites/, "invites-and-statuses"],
  [/^\/activity/, "activity"],
  [/^\/passes\/price/, "set-your-price"],
  [/^\/passes\/bank/, "add-your-bank"],
  [/^\/passes/, "your-code-and-link"],
  [/^\/money/, "your-money-statement"],
  [/^\/agreement/, "your-deal-with-driverush"],
  [/^\/live/, "live-classes"],
  [/^\/team/, "add-an-admin"],
  [/^\/branches/, "branches"],
  [/^\/cars/, "your-cars-on-the-board"],
  [/^\/profile\/logo/, "your-logo"],
  [/^\/profile\/branches/, "branch-details-and-map"],
  [/^\/profile/, "your-school-profile"],
  [/^\/?$/, "the-dashboard"],
];

/** The guide for a dashboard page, from the browser's path. */
export function helpForSchoolPath(pathname: string): string {
  const rest = pathname.replace(/^\/school\/[^/]+/, "");
  const hit = HELP_FOR_PAGE.find(([pattern]) => pattern.test(rest));
  return hit ? helpPath(hit[1]) : HELP_PATH;
}
