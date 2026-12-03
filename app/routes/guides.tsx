/**
 * `/guides`: everything there is to read, in one list. It is where the Guides
 * tab goes. The pages it links to are unchanged; this only gathers the links
 * that used to be spread over the home page, the footer and the ends of other
 * guides.
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ChevronRightIcon } from "~/components/brand/icons";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { PageHero } from "~/components/page/page-hero";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "~/components/ui/item";
import { BOARD_GUIDES } from "~/lib/board-guides";
import { SIGN_CLASS_PAGES } from "~/lib/sign-class-pages";
import { breadcrumbLd, graphLd, pageMeta } from "~/lib/site";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import type { Route } from "./+types/guides";

const PATH = "/guides";
const TITLE = "Driving test guides for Kenya";
const DESCRIPTION =
  "Every DriveRush guide in one place: the NTSA test and fees, driving schools, the Model Town Board's lanes, rules and parking, and road signs by class.";

type Entry = { to: string; title: string; blurb: string };

const GROUPS: readonly { title: string; items: readonly Entry[] }[] = [
  {
    title: "The test",
    items: [
      {
        to: "/ntsa-test",
        title: "The NTSA test",
        blurb:
          "The steps, what NTSA charges, the board's rules in brief, and practice questions.",
      },
      {
        to: "/ntsa-test/questions",
        title: "NTSA practice questions",
        blurb:
          "Every theory practice question we have, by topic, each with its source.",
      },
      {
        to: "/driving-schools-kenya",
        title: "Driving schools in Kenya",
        blurb: "What schools charge, and how to check that one is licensed.",
      },
    ],
  },
  {
    title: "The Model Town Board",
    items: BOARD_GUIDES.map((guide) => ({
      to: guide.path,
      title: guide.name,
      blurb: guide.blurb,
    })),
  },
  {
    title: "Road signs",
    items: SIGN_CLASS_PAGES.map((page) => ({
      to: page.path,
      title: page.name,
      blurb: page.lede,
    })),
  },
  {
    title: "More",
    items: [
      {
        to: "/blogs",
        title: "Blog",
        blurb: "How to memorise the signs, and how to prepare for the test.",
      },
      {
        to: "/about",
        title: "About DriveRush",
        blurb: "Who makes this, and where the rules and signs come from.",
      },
    ],
  },
];

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Guides", url: PATH },
      ]),
    ),
  ];
}

export default function Guides() {
  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <PageHero
          size="md"
          eyebrow="Guides"
          title={
            <>
              Everything there is <em>to read.</em>
            </>
          }
          lede="The test, the board and the signs."
        />
        <div className="mx-auto grid w-full max-w-5xl gap-14 px-5 pb-20 sm:gap-16 sm:px-9">
          {GROUPS.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h2 className="m-0 mb-5 font-headline text-[clamp(28px,3.6vw,36px)] leading-[1.1] font-normal tracking-tight text-ink">
                {group.title}
              </h2>
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                {group.items.map((item) => (
                  <li key={item.to} className="flex">
                    <Item
                      asChild
                      variant="outline"
                      className="flex-nowrap items-start rounded-2xl p-4 lip-paper hover:border-ink/25 sm:p-5"
                    >
                      <Link prefetch={linkPrefetch()} to={item.to}>
                        <ItemContent>
                          <ItemTitle className="font-display text-[16.5px]">
                            {item.title}
                          </ItemTitle>
                          <ItemDescription className="mt-1 text-[14px] leading-relaxed">
                            {item.blurb}
                          </ItemDescription>
                        </ItemContent>
                        <Icon
                          icon={ChevronRightIcon}
                          size={18}
                          className="mt-0.5 shrink-0 text-ink-3"
                        />
                      </Link>
                    </Item>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
