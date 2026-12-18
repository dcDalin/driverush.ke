/**
 * `/privacy`: what DriveRush stores and measures, and what others see
 * (the leaderboards, a learner's school). Keep it in step with
 * `docs/analytics.md`, `app/lib/posthog.ts` and `docs/leaderboards.md`.
 */
import { GuideLayout } from "~/components/brand/guide-layout";
import Body from "~/guides/privacy.mdx";
import { PRIVACY_PAGE } from "~/lib/page-titles";
import { breadcrumbLd, graphLd, guideLd, pageMeta } from "~/lib/site";

import type { Route } from "./+types/privacy";

const PATH = "/privacy";
const CHECKED = "2026-12-13";
const { title: TITLE, description: DESCRIPTION } = PRIVACY_PAGE;

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Privacy", url: PATH },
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

export default function Privacy() {
  return (
    <GuideLayout
      kicker="Privacy"
      title={
        <>
          Privacy. <em>In plain words.</em>
        </>
      }
      lede="You practise with a free account. Here's what we keep, what others see and what we measure."
      checked={CHECKED}
      dateLabel="Updated"
    >
      <Body />
    </GuideLayout>
  );
}
