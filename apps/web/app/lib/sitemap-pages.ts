/**
 * The sitemap's fixed pages (`routes/sitemap-xml.ts` adds signs, posts and
 * help guides). Kept apart from the route so a unit test can read it without
 * the blog's MDX: `app/lib/robots.test.ts` checks that no page here is one
 * `robots.txt` closes.
 */
import {
  BOARD_CHECKED,
  BOARD_GUIDES,
  BOARD_PATH,
  BOARD_QUESTIONS_PDF,
} from "~/lib/board-guides";
import { DRIVING_SCHOOL_PAGES } from "~/lib/driving-school-pages";
import {
  NTSA_QUESTIONS_CHECKED,
  NTSA_QUESTIONS_PATH,
} from "~/lib/ntsa-questions-page";
import { SIGN_CLASS_PAGES } from "~/lib/sign-class-pages";

export const STATIC_LAST_MODIFIED = "2026-12-13";

export type SitemapEntry = {
  path: string;
  changefreq: "daily" | "weekly" | "monthly" | "yearly";
  priority: string;
  lastmod: string;
  /** A picture on the page, for image search. */
  image?: { loc: string; title: string };
};

export function page(
  path: string,
  priority: string,
  changefreq: SitemapEntry["changefreq"] = "monthly",
  lastmod: string = STATIC_LAST_MODIFIED,
): SitemapEntry {
  return { path, priority, changefreq, lastmod };
}

export const STATIC_PAGES: SitemapEntry[] = [
  page("/", "1.0", "weekly"),
  // The Model Town Board is what most learners come for.
  page(BOARD_PATH, "1.0", "weekly", BOARD_CHECKED),
  ...BOARD_GUIDES.map((guide) =>
    page(guide.path, "0.8", "monthly", BOARD_CHECKED),
  ),
  // The free questions PDF, for "model town board pdf" searches.
  page(BOARD_QUESTIONS_PDF, "0.5", "monthly", BOARD_CHECKED),
  page("/road-signs", "0.9", "weekly"),
  page("/guides", "0.6"),
  page("/ntsa-test", "0.9"),
  page(NTSA_QUESTIONS_PATH, "0.8", "monthly", NTSA_QUESTIONS_CHECKED),
  page("/driving-schools-kenya", "0.9"),
  ...DRIVING_SCHOOL_PAGES.map((school) =>
    page(school.path, "0.7", "monthly", school.checked),
  ),
  ...SIGN_CLASS_PAGES.map((p) => page(p.path, "0.8", "monthly", p.checked)),
  page("/blogs", "0.7", "weekly"),
  page("/derevaprep-alternative", "0.5"),
  page("/schools", "0.6"),
  page("/about", "0.4", "yearly"),
  page("/privacy", "0.2", "yearly"),
  page("/terms", "0.2", "yearly"),
];
