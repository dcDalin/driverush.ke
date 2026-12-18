/**
 * `/help`: the help centre for driving schools (owner, 2026-12-09: schools
 * unblock themselves instead of calling). Every guide by section, a search
 * over their titles, descriptions and keywords, three to start with, and
 * how to reach DriveRush. Public and prerendered; the dashboard's Help
 * button and the footer link here.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronRightIcon,
  SearchIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Input } from "@workspace/ui/components/ui/input";
import * as React from "react";
import { Link } from "react-router";

import { HelpContact } from "~/components/help/help-contact";
import { PageHero } from "~/components/page/page-hero";
import { getAllHelp } from "~/lib/help";
import {
  HELP_PATH,
  HELP_ROLE_LABEL,
  HELP_SECTIONS,
  helpPath,
  type HelpRole,
  type HelpSectionId,
} from "~/lib/help-sections";
import { breadcrumbLd, graphLd, pageMeta } from "~/lib/site";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import type { Route } from "./+types/help";

const TITLE = "Help for driving schools on DriveRush";
const DESCRIPTION =
  "Step-by-step guides for driving school owners and admins: add students, set your price and bank, run branches and your team, and help learners join.";

/** Where a new owner starts. */
const START_HERE = [
  "take-over-your-school",
  "get-your-school-ready",
  "add-a-student",
] as const;

type Entry = {
  slug: string;
  title: string;
  description: string;
  section: HelpSectionId;
  role: HelpRole;
  /** Lower-cased title, description and keywords, for the search. */
  haystack: string;
};

export function loader() {
  const entries: Entry[] = getAllHelp().map((a) => ({
    slug: a.slug,
    title: a.title,
    description: a.description,
    section: a.section,
    role: a.role,
    haystack: [a.title, a.description, ...a.keywords].join(" ").toLowerCase(),
  }));
  return { entries };
}

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: TITLE,
      description: DESCRIPTION,
      path: HELP_PATH,
      extraKeywords: ["driving school software Kenya", "DriveRush for schools"],
    }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Help for schools", url: HELP_PATH },
      ]),
    ),
  ];
}

/** Every word typed must be somewhere in the guide's text. */
function matches(entry: Entry, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => entry.haystack.includes(word));
}

function GuideRow({ entry }: { entry: Entry }) {
  return (
    <li>
      <Link
        prefetch={linkPrefetch()}
        to={helpPath(entry.slug)}
        className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-paper-2 sm:px-5"
      >
        <span className="min-w-0">
          <span className="block font-display text-[16px] leading-snug font-semibold text-ink">
            {entry.title}
          </span>
          <span className="mt-0.5 block text-[14px] leading-relaxed text-ink-3">
            {entry.description}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {entry.role === "owner" ? (
            <Badge
              variant="outline"
              className="hidden rounded-full sm:inline-flex"
            >
              {HELP_ROLE_LABEL.owner}
            </Badge>
          ) : null}
          <Icon
            icon={ChevronRightIcon}
            size={18}
            className="mt-0.5 text-ink-3"
          />
        </span>
      </Link>
    </li>
  );
}

function GuideList({ entries }: { entries: Entry[] }) {
  return (
    <ul className="m-0 list-none divide-y divide-line-soft overflow-hidden rounded-2xl border border-line bg-surface p-0 lip-paper">
      {entries.map((entry) => (
        <GuideRow key={entry.slug} entry={entry} />
      ))}
    </ul>
  );
}

export default function Help({ loaderData }: Route.ComponentProps) {
  const { entries } = loaderData;
  const [query, setQuery] = React.useState("");
  const searching = query.trim().length > 0;
  const found = searching ? entries.filter((e) => matches(e, query)) : [];
  const start = START_HERE.map((slug) =>
    entries.find((e) => e.slug === slug),
  ).filter((e): e is Entry => e != null);

  return (
    <main className="min-h-screen text-ink">
      <PageHero
        size="md"
        eyebrow="Help for driving schools"
        title={
          <>
            Run your school on DriveRush. <em>Step by step.</em>
          </>
        }
        lede="Guides for school owners and admins: every page of your dashboard, what your students see, and what to do when something is stuck."
      >
        <form
          role="search"
          className="mt-8 w-full max-w-xl"
          onSubmit={(event) => event.preventDefault()}
        >
          <label htmlFor="help-search" className="sr-only">
            Search the guides
          </label>
          <div className="relative">
            <Icon
              icon={SearchIcon}
              size={18}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3"
            />
            <Input
              id="help-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search: add students, M-Pesa, bank, price..."
              autoComplete="off"
              className="h-12 rounded-full pl-11 text-[16px]"
            />
          </div>
        </form>
      </PageHero>

      <div className="mx-auto grid w-full max-w-5xl gap-14 px-5 pb-20 sm:px-9">
        {searching ? (
          <section aria-label="Search results" aria-live="polite">
            <h2 className="m-0 mb-5 font-headline text-[clamp(26px,3.4vw,32px)] leading-[1.1] font-normal tracking-tight text-ink">
              {found.length === 0
                ? "No guide matches that"
                : found.length === 1
                  ? "1 guide"
                  : `${found.length} guides`}
            </h2>
            {found.length > 0 ? (
              <GuideList entries={found} />
            ) : (
              <p className="m-0 text-[16px] text-ink-2">
                Try fewer or other words, look through the sections below, or
                talk to us.
              </p>
            )}
          </section>
        ) : (
          <section aria-label="Start here">
            <h2 className="m-0 mb-2 font-headline text-[clamp(28px,3.6vw,36px)] leading-[1.1] font-normal tracking-tight text-ink">
              New to DriveRush?{" "}
              <em className="text-rush italic">Start here.</em>
            </h2>
            <p className="m-0 mb-5 text-[16px] text-ink-2">
              Three guides take a new school from the welcome email to its first
              students.
            </p>
            <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3 sm:gap-4">
              {start.map((entry, i) => (
                <li key={entry.slug} className="flex">
                  <Link
                    prefetch={linkPrefetch()}
                    to={helpPath(entry.slug)}
                    className="flex w-full flex-col rounded-2xl border border-line bg-surface p-4 lip-paper hover:border-ink/25 sm:p-5"
                  >
                    <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                      Step {i + 1}
                    </span>
                    <span className="mt-1 font-display text-[16.5px] leading-snug font-semibold text-ink">
                      {entry.title}
                    </span>
                    <span className="mt-1 text-[14px] leading-relaxed text-ink-3">
                      {entry.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {HELP_SECTIONS.map((section) => {
          const list = entries.filter((e) => e.section === section.id);
          if (list.length === 0) return null;
          return (
            <section
              key={section.id}
              id={section.id}
              aria-label={section.title}
              className="scroll-mt-24"
            >
              <h2 className="m-0 font-headline text-[clamp(28px,3.6vw,36px)] leading-[1.1] font-normal tracking-tight text-ink">
                {section.title}
              </h2>
              <p className="m-0 mt-2 mb-5 text-[16px] text-ink-2">
                {section.blurb}
              </p>
              <GuideList entries={list} />
            </section>
          );
        })}

        <HelpContact location="help_index" />
      </div>
    </main>
  );
}
