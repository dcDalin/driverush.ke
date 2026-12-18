/**
 * The help centre's articles (`app/help/*.mdx`): every file's frontmatter,
 * checked and sorted by section, then by `order`. Server only, as the blog
 * manifest (`blog.ts`): the help routes read it in their loaders and hand
 * the browser what a page shows. Each article's text loads on its own page
 * through `HELP_BODIES` (`help-page.ts`). The slug is the file's name.
 */
import {
  HELP_SECTIONS,
  type HelpRole,
  type HelpSectionId,
} from "./help-sections";

export type HelpArticle = {
  slug: string;
  title: string;
  /** For search results and the article's meta description. */
  description: string;
  section: HelpSectionId;
  /** Its place in the section, from 1. */
  order: number;
  /** Who can do it: the owner only, or the owner and the admins. */
  role: HelpRole;
  /** ISO date the steps were last checked against the dashboard. */
  updated: string;
  /** Words a school might search with that the title does not use. */
  keywords: string[];
};

const FRONTMATTER = import.meta.glob<Partial<HelpArticle>>("../help/*.mdx", {
  eager: true,
  import: "frontmatter",
});

const SECTION_IDS: readonly string[] = HELP_SECTIONS.map((s) => s.id);

function check(path: string, fm: Partial<HelpArticle> | undefined) {
  const slug = path.replace(/^.*\//, "").replace(/\.mdx$/, "");
  if (!fm) throw new Error(`Help article ${path} has no frontmatter`);
  for (const key of [
    "title",
    "description",
    "section",
    "order",
    "role",
    "updated",
  ] as const) {
    if (fm[key] == null) {
      throw new Error(`Help article ${path} is missing frontmatter.${key}`);
    }
  }
  if (!SECTION_IDS.includes(fm.section!)) {
    throw new Error(`Help article ${path} has no section ${fm.section}`);
  }
  // YAML reads a bare 500 as a number; meta keywords need words.
  const keywords = (fm.keywords ?? []).map(String);
  return { ...fm, slug, keywords } as HelpArticle;
}

const sectionIndex = (id: HelpSectionId) => SECTION_IDS.indexOf(id);

const ALL: HelpArticle[] = Object.entries(FRONTMATTER)
  .map(([path, fm]) => check(path, fm))
  .sort(
    (a, b) =>
      sectionIndex(a.section) - sectionIndex(b.section) || a.order - b.order,
  );

/** Every article, in reading order. */
export function getAllHelp(): HelpArticle[] {
  return ALL;
}

export function getHelp(slug: string): HelpArticle | undefined {
  return ALL.find((a) => a.slug === slug);
}

/** The article before and after this one, in reading order. */
export function helpNeighbours(slug: string) {
  const at = ALL.findIndex((a) => a.slug === slug);
  return {
    previous: at > 0 ? ALL[at - 1] : undefined,
    next: at >= 0 && at < ALL.length - 1 ? ALL[at + 1] : undefined,
  };
}

/** The other articles of the article's section. */
export function helpInSection(article: HelpArticle): HelpArticle[] {
  return ALL.filter(
    (a) => a.section === article.section && a.slug !== article.slug,
  );
}

/** The newest `updated` of all: the help centre's own date. */
export function helpUpdated(): string {
  return ALL.reduce((max, a) => (a.updated > max ? a.updated : max), "");
}
