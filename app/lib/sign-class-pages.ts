/**
 * One guide page per big sign class, at `/road-signs/<class>-signs`. Only the
 * four classes with enough signs to fill a page get one: priority (2 signs) and
 * additional panels (4) stay as sections of the `/road-signs` hub. The long text
 * is MDX in `app/guides/`; the route adds the class's signs below it.
 */
import type { SignCategoryId } from "~/lib/image-focus";

export type SignClassPage = {
  category: SignCategoryId;
  path: string;
  /** SERP and og title. */
  title: string;
  description: string;
  /** The page's H1, with the words people search for. */
  heading: string;
  /** Short name for breadcrumbs and links. */
  name: string;
  lede: string;
  /** The date the page first went live. */
  published: string;
  checked: string;
};

export const SIGN_CLASS_PAGES: SignClassPage[] = [
  {
    category: "warning",
    path: "/road-signs/warning-signs",
    name: "Warning signs",
    title: "Warning road signs in Kenya: the red triangles",
    heading: "Warning road signs in Kenya",
    description:
      "All 39 Kenyan warning signs: 34 triangles in five groups, plus level crossing and chevron markers, with the mirror-image pairs people mix up.",
    lede: "The red triangles, in five groups, with the pairs people read backwards and what to do when you see one.",
    published: "2026-11-10",
    checked: "2026-12-12",
  },
  {
    category: "mandatory",
    path: "/road-signs/mandatory-signs",
    name: "Mandatory signs",
    title: "Mandatory road signs in Kenya: the blue circles",
    heading: "Mandatory road signs in Kenya",
    description:
      "The 10 Kenyan mandatory signs: blue circles that tell you what you must do, how to read the arrows, and the red signs with the same picture.",
    lede: "The blue circles that tell you what you must do, and how to tell them from the red signs with the same picture.",
    published: "2026-11-10",
    checked: "2026-11-21",
  },
  {
    category: "prohibitory",
    path: "/road-signs/prohibitory-signs",
    name: "Prohibitory signs",
    title: "Prohibitory road signs in Kenya: the red rings",
    heading: "Prohibitory road signs in Kenya",
    description:
      "The 33 Kenyan prohibitory signs in six groups: entry, size and weight, turns, speed, stopping and parking. How to read the numbers and the bars.",
    lede: "The red rings that tell you what you may not do, in six groups, with how to read the numbers and the bars.",
    published: "2026-11-10",
    checked: "2026-11-10",
  },
  {
    category: "informatory",
    path: "/road-signs/information-signs",
    name: "Information signs",
    title: "Information and direction signs in Kenya",
    heading: "Information and direction signs in Kenya",
    description:
      "The 57 Kenyan information signs: green and white direction signs, route signs after a junction, blue service signs and the markers in between.",
    lede: "The rectangles that tell you where you are, where a road goes and where to find help, and what their colours mean.",
    published: "2026-12-12",
    checked: "2026-12-12",
  },
];

const BY_PATH = new Map(SIGN_CLASS_PAGES.map((p) => [p.path, p]));
const BY_CATEGORY = new Map(SIGN_CLASS_PAGES.map((p) => [p.category, p]));

export function signClassPageByPath(path: string): SignClassPage | undefined {
  return BY_PATH.get(path.replace(/\/+$/, ""));
}

export function signClassPage(
  category: SignCategoryId | undefined,
): SignClassPage | undefined {
  return category ? BY_CATEGORY.get(category) : undefined;
}
