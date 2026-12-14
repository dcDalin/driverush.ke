/**
 * The search titles and descriptions of the site's fixed pages, kept here
 * (not in their routes, which load MDX) so `title-lengths.test.ts` holds
 * them to what a search result shows whole: 60 characters with
 * " · DriveRush", 155 for the description (Lighthouse and SEO audit,
 * 2026-12-13).
 */
import { freeLabel } from "./board/free-copy";
import { SIGN_COUNT } from "./road-signs";

export type PageTitle = { title: string; description: string };

/** `/`: the board first, then the signs, then theory (owner, 2026-12-03). */
export const HOME_PAGE: PageTitle = {
  title: "Model Town Board, Kenya road signs and theory",
  description: `Practise the Model Town Board online, then learn ${SIGN_COUNT} Kenyan road signs and the driving theory for your NTSA test. ${freeLabel()} with a free account.`,
};

export const NTSA_TEST_PAGE: PageTitle = {
  title: "NTSA test in Kenya: steps, fees and questions",
  description:
    "How the NTSA driving test works in 2026: the steps, what NTSA charges, what the test covers, and practice questions with answers and sources.",
};

export const ABOUT_PAGE: PageTitle = {
  title: "About DriveRush: who we are and how we check facts",
  description:
    "DriveRush helps you practise the Model Town Board and road signs for the NTSA test. Built in Nairobi by Gonasi; not affiliated with the NTSA.",
};

/** `/schools`: the page we send driving schools, to partner with us. */
export const SCHOOLS_PAGE: PageTitle = {
  title: "DriveRush for driving schools in Kenya",
  description:
    "Your school's own cars on the 3D Model Town Board, a dashboard of who is ready for the test, and your pass at your price. We set it all up for you.",
};

export const PRIVACY_PAGE: PageTitle = {
  title: "Privacy: what DriveRush stores and measures",
  description:
    "What DriveRush keeps, what the leaderboards and your driving school see, what our analytics use, who else is involved, and how to delete your data.",
};

/** `/blogs`: whole, the brand leads (no suffix). */
export const BLOG_PAGE: PageTitle = {
  title: "DriveRush Blog: NTSA, road signs and driving in Kenya",
  description:
    "Honest, practical writing on the NTSA test, Kenyan road signs, getting your driving licence, and surviving Nairobi traffic, from the team behind DriveRush.",
};
