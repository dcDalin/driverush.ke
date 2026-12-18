/**
 * Chrome around one help article: the way back to the help centre, the
 * article's top (its section, title, what it covers, who can do it and when
 * the steps were checked), the reading, the rest of its section, the next
 * guide, and how to reach DriveRush when none of it answered the question.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronRightIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import type * as React from "react";
import { Link } from "react-router";

import { HelpContact } from "~/components/help/help-contact";
import { PageHero } from "~/components/page/page-hero";
import {
  HELP_PATH,
  HELP_ROLE_LABEL,
  helpPath,
  type HelpRole,
} from "~/lib/help-sections";
import { kenyaDate } from "~/lib/kenya-dates";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

export type HelpLink = { slug: string; title: string };

function formatDate(date: string) {
  return kenyaDate(new Date(`${date}T12:00:00Z`), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function HelpArticleLayout({
  sectionTitle,
  title,
  description,
  role,
  updated,
  inSection,
  next,
  children,
}: {
  sectionTitle: string;
  title: string;
  description: string;
  role: HelpRole;
  updated: string;
  inSection: HelpLink[];
  next?: HelpLink;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen text-ink">
      <div className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-9 sm:pt-8">
        <Button
          variant="quiet"
          size="sm"
          asChild
          className="-ml-2 text-ink-3 hover:text-ink"
        >
          <Link prefetch={linkPrefetch()} to={HELP_PATH}>
            <Icon icon={ArrowLeftIcon} size={16} />
            Help for schools
          </Link>
        </Button>
      </div>

      <PageHero
        align="start"
        size="md"
        className="max-w-3xl pt-4 sm:pt-6"
        eyebrow={sectionTitle}
        title={title}
        lede={description}
        actions={
          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-ink-3">
            <Badge variant="outline" className="rounded-full">
              {HELP_ROLE_LABEL[role]}
            </Badge>
            <span>Checked {formatDate(updated)}</span>
          </div>
        }
      />

      <div className="mx-auto w-full max-w-3xl px-5 pb-20 sm:px-9">
        <article>{children}</article>

        {next ? (
          <Link
            prefetch={linkPrefetch()}
            to={helpPath(next.slug)}
            className="mt-14 flex items-center justify-between gap-4 rounded-3xl border border-line bg-surface px-5 py-4 lip-paper hover:border-ink/25 sm:px-6"
          >
            <span>
              <span className="block text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                Next
              </span>
              <span className="mt-1 block font-display text-[16.5px] font-semibold text-ink">
                {next.title}
              </span>
            </span>
            <Icon
              icon={ArrowRightIcon}
              size={18}
              className="shrink-0 text-ink-3"
            />
          </Link>
        ) : null}

        {inSection.length > 0 ? (
          <nav aria-label={`More in ${sectionTitle}`} className="mt-12">
            <h2 className="m-0 mb-4 font-headline text-[26px] leading-tight font-normal tracking-tight text-ink">
              More in {sectionTitle.toLowerCase()}
            </h2>
            <ul className="m-0 list-none divide-y divide-line-soft rounded-2xl border border-line bg-surface p-0">
              {inSection.map((link) => (
                <li key={link.slug}>
                  <Link
                    prefetch={linkPrefetch()}
                    to={helpPath(link.slug)}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-[15px] text-ink-2 hover:text-ink"
                  >
                    {link.title}
                    <Icon
                      icon={ChevronRightIcon}
                      size={16}
                      className="shrink-0 text-ink-3"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <HelpContact location="help_article" className="mt-12" />
      </div>
    </main>
  );
}
