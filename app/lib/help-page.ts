/**
 * What a help page needs in the browser: each article's text, loaded on its
 * own page only (`mdx-bodies.tsx`). The list of articles (`help.ts`) stays on
 * the server. An article's file is named by its slug (`app/help/<slug>.mdx`).
 */
import { mdxBodies, type MdxModule, slugAfter } from "~/lib/mdx-bodies";

export const HELP_BODIES = mdxBodies(
  import.meta.glob<MdxModule>("../help/*.mdx"),
  { fileFor: (pathname) => slugAfter(pathname, "/help/", helpFile) },
);

export function helpFile(slug: string): string {
  return `../help/${slug}.mdx`;
}
