/**
 * Chrome for the permanent guides (NTSA test, Model Town Board, driving schools).
 * A reading page, Brilliant's clean way (owner, 2026-12-03): `PageHero` to
 * the left in the reading column, the byline under the lede, the scene as a
 * framed picture (tablet and up), then the page's one thing to do (`lead`)
 * and the reading. The body is MDX, so plain markdown picks up the same
 * styling as the blog. The way to the trainers is the tab bar and the top
 * bar, on every page.
 */
import * as React from "react";
import { Link } from "react-router";

import { useHashOpens } from "~/components/brand/guide-fold";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { PageHero } from "~/components/page/page-hero";
import { SITE } from "~/lib/site";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

/** "2026-11-05" reads as "5 November 2026", without a timezone shifting the day. */
function formatChecked(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The scene, cropped to a wide banner in a soft frame. */
function GuideArt({ art }: { art: React.ReactNode }) {
  const scene = React.isValidElement<{ crop?: boolean; className?: string }>(
    art,
  )
    ? React.cloneElement(art, { crop: true, className: "block size-full" })
    : art;
  return (
    // Phones skip the art so the reading stays near the top.
    <div className="mb-12 hidden aspect-[2/1] overflow-hidden rounded-2xl border border-line bg-paper-2 sm:block">
      {scene}
    </div>
  );
}

export function GuideLayout({
  kicker,
  title,
  lede,
  ledeFirstOnly,
  checked,
  dateLabel = "Checked",
  byline = true,
  art,
  lead,
  children,
}: {
  kicker: string;
  title: React.ReactNode;
  lede: string;
  /**
   * The lede is a pitch for a first visit: a learner who has started the
   * board course is not shown it again (`course-label.css`).
   */
  ledeFirstOnly?: boolean;
  /** ISO date the facts on the page were last checked. */
  checked: string;
  dateLabel?: string;
  /** Who wrote it and when it was checked. Off on pages that are for doing. */
  byline?: boolean;
  /** A scene from `art/scenes`, under the headline on tablet and up. */
  art?: React.ReactNode;
  /** The thing to do on this page, shown above the reading. */
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  useHashOpens();
  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <PageHero
          align="start"
          size="md"
          className="max-w-3xl"
          eyebrow={kicker}
          title={title}
          lede={
            <>
              <span
                data-first-only={ledeFirstOnly ? "" : undefined}
                className="block"
              >
                {lede}
              </span>
              {byline ? (
                <span className="mt-4 block text-[13.5px] leading-snug text-ink-3">
                  By{" "}
                  <Link
                    prefetch={linkPrefetch()}
                    to="/about"
                    className="font-semibold text-ink-2 hover:text-ink hover:underline"
                  >
                    {SITE.byline}
                  </Link>{" "}
                  · {dateLabel} {formatChecked(checked)}
                </span>
              ) : null}
            </>
          }
        />

        <div className="mx-auto w-full max-w-3xl px-5 pb-20 sm:px-9">
          {art ? <GuideArt art={art} /> : null}
          {lead ? <div className="mb-6">{lead}</div> : null}
          <article>{children}</article>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
