/**
 * `/about`: who runs DriveRush, what it isn't, and how its facts get checked.
 */
import { OpenRoadScene } from "~/components/brand/art/scenes";
import { GuideLayout } from "~/components/brand/guide-layout";
import Body from "~/guides/about.mdx";
import { ABOUT_PAGE } from "~/lib/page-titles";
import { breadcrumbLd, graphLd, guideLd, pageMeta } from "~/lib/site";

import type { Route } from "./+types/about";

const PATH = "/about";
const CHECKED = "2026-11-05";
const { title: TITLE, description: DESCRIPTION } = ABOUT_PAGE;

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "About DriveRush", url: PATH },
      ]),
      guideLd({
        title: TITLE,
        description: DESCRIPTION,
        path: PATH,
        checked: CHECKED,
        published: "2026-11-05",
      }),
    ),
  ];
}

export default function About() {
  return (
    <GuideLayout
      art={<OpenRoadScene />}
      kicker="About"
      title={
        <>
          About <em>DriveRush.</em>
        </>
      }
      lede="Who runs this site, what it isn't, and how we check what we publish."
      checked={CHECKED}
    >
      <Body />
    </GuideLayout>
  );
}
