/**
 * `/terms`: the terms of service, in plain words. Keep it in step with what
 * the product does: passes and prices (`docs/schools/payments.md`), refunds
 * (the su refunds DriveRush's own pass, never a school's), accounts
 * (`docs/accounts.md`) and `/privacy`. Google's sign-in page links here.
 */
import { GuideLayout } from "~/components/brand/guide-layout";
import Body from "~/guides/terms.mdx";
import { breadcrumbLd, graphLd, guideLd, pageMeta } from "~/lib/site";

import type { Route } from "./+types/terms";

const PATH = "/terms";
const CHECKED = "2026-12-09";
const TITLE = "Terms of service: using DriveRush";
const DESCRIPTION =
  "The terms for using DriveRush: what it is and is not, your account, passes and payments, refunds, your driving school, fair use and how to reach us.";

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Terms", url: PATH },
      ]),
      guideLd({
        title: TITLE,
        description: DESCRIPTION,
        path: PATH,
        checked: CHECKED,
        published: "2026-12-09",
      }),
    ),
  ];
}

export default function Terms() {
  return (
    <GuideLayout
      kicker="Terms"
      title={
        <>
          Terms. <em>In plain words.</em>
        </>
      }
      lede="What DriveRush is, what a pass gets you, and what we ask of each other."
      checked={CHECKED}
      dateLabel="Updated"
    >
      <Body />
    </GuideLayout>
  );
}
