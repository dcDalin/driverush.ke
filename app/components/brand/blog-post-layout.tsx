import type * as React from "react";
import { Link } from "react-router";

import { BlogCard, formatDate } from "~/components/brand/blog-card";
import { Icon } from "~/components/brand/icon";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PelicanIcon,
  Sign3DIcon,
} from "~/components/brand/icons";
import { ShareButton } from "~/components/brand/share-button";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { PageHero } from "~/components/page/page-hero";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import type { BlogPost } from "~/lib/blog";
import { SITE } from "~/lib/site";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

type BlogPostLayoutProps = {
  post: BlogPost;
  related: BlogPost[];
  children: React.ReactNode;
};

/** Keeps the trainers one click away, even for readers who never reach the end. */
function TryItNowPanel() {
  return (
    <aside className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface px-5 py-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:px-6">
      <div>
        <p className="m-0 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
          Try it now
        </p>
        <p className="m-0 mt-1 text-[15.5px] leading-snug font-semibold text-ink">
          Memorise your road signs, 10 at a time.
        </p>
      </div>
      <Button variant="rush" asChild className="rounded-full">
        <Link prefetch={linkPrefetch()} to="/road-signs">
          Start training
          <Icon icon={ArrowRightIcon} size={16} />
        </Link>
      </Button>
    </aside>
  );
}

/** On a phone a one-line label is wider than the screen: it wraps and fills. */
const WRAP_ON_PHONE =
  "max-sm:h-auto max-sm:min-h-14 max-sm:w-full max-sm:px-4 max-sm:py-3 max-sm:text-center max-sm:whitespace-normal";

/**
 * Chrome around the rendered MDX body: the way back to every post, the
 * post's top (`PageHero` to the left in the reading column: kicker and
 * date, title, lede, byline, share), the reading, then the way into the
 * trainers and the posts to read next. The MDX content is the `children`;
 * everything else lives here.
 */
export function BlogPostLayout({
  post,
  related,
  children,
}: BlogPostLayoutProps) {
  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <div className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-9 sm:pt-8">
          <Button
            variant="quiet"
            size="sm"
            asChild
            className="-ml-2 text-ink-3 hover:text-ink"
          >
            <Link prefetch={linkPrefetch()} to="/blogs">
              <Icon icon={ArrowLeftIcon} size={16} />
              All posts
            </Link>
          </Button>
        </div>

        <PageHero
          align="start"
          size="md"
          className="max-w-3xl pt-4 sm:pt-6"
          eyebrow={
            <>
              {post.kicker ?? `${post.category} · ${post.tone}`} ·{" "}
              <time dateTime={post.date}>{formatDate(post.date)}</time>
            </>
          }
          title={post.title}
          lede={post.lede}
          actions={
            // Share sits with the byline, where readers look once they've
            // decided the piece is worth passing on. Posts share their own
            // canonical URL, not a /s hop, so the link equity stays here.
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13.5px] text-ink-3">
                <span>{post.readingMinutes} min read</span>
                <span aria-hidden>·</span>
                <span>
                  By{" "}
                  <Link
                    prefetch={linkPrefetch()}
                    to="/about"
                    className="font-semibold text-ink-2 hover:text-ink hover:underline"
                  >
                    {SITE.byline}
                  </Link>
                </span>
                {post.tags.length > 0 && (
                  <span className="flex flex-wrap gap-1.5">
                    {post.tags.slice(0, 3).map((t) => (
                      <Badge
                        key={t}
                        variant="outline"
                        className="rounded-full lowercase"
                      >
                        {t}
                      </Badge>
                    ))}
                  </span>
                )}
              </div>
              <ShareButton
                surface="blog_post"
                size="sm"
                className="rounded-full"
                payload={{
                  kind: "page",
                  path: `/blogs/${post.slug}`,
                  title: post.title,
                  text: post.description,
                }}
              />
            </div>
          }
        />

        <div className="mx-auto w-full max-w-3xl px-5 sm:px-9">
          <TryItNowPanel />

          {/* Buttons a post puts in its text never wrap on their own, and a
              long label is wider than a phone: there they wrap and fit. */}
          <article className="pt-8 pb-6 [&_[data-slot=button]]:rounded-full max-sm:[&_[data-slot=button]]:h-auto max-sm:[&_[data-slot=button]]:min-h-14 max-sm:[&_[data-slot=button]]:max-w-full max-sm:[&_[data-slot=button]]:px-4 max-sm:[&_[data-slot=button]]:py-3 max-sm:[&_[data-slot=button]]:text-center max-sm:[&_[data-slot=button]]:whitespace-normal">
            {children}
          </article>
        </div>

        {/* The way into the live product, as home closes: one card, one
            main action. */}
        <section className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-9 sm:py-16">
          <div className="grid justify-items-center gap-5 rounded-3xl border border-line bg-surface px-6 py-10 text-center shadow-[0_3px_0_0_var(--color-paper-lip)] sm:py-14">
            <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
              Stop reading. Practise the signs.
            </p>
            <h2 className="m-0 max-w-[22ch] font-headline text-[clamp(30px,4.4vw,44px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic">
              The fastest way to remember Kenyan road signs is{" "}
              <em>to play with them</em>.
            </h2>
            <div className="mt-2 flex w-full flex-wrap items-center justify-center gap-3">
              <Button
                variant="rush"
                size="lg"
                asChild
                className={cn("rounded-full", WRAP_ON_PHONE)}
              >
                <Link prefetch={linkPrefetch()} to="/road-signs/pelican">
                  <Icon icon={PelicanIcon} size={18} />
                  Train on the Pelican chart
                </Link>
              </Button>
              <Button
                variant="paper"
                size="lg"
                asChild
                className={cn("rounded-full", WRAP_ON_PHONE)}
              >
                <Link prefetch={linkPrefetch()} to="/road-signs/3d">
                  <Icon icon={Sign3DIcon} size={18} />
                  Spin signs in 3D
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="mx-auto w-full max-w-5xl px-5 pb-20 sm:px-9">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <h2 className="m-0 font-headline text-[clamp(30px,4.2vw,40px)] leading-[1.05] font-normal tracking-tight text-ink">
                Keep <em>reading</em>
              </h2>
              <Button variant="quiet-rush" size="sm" asChild>
                <Link prefetch={linkPrefetch()} to="/blogs">
                  All posts
                  <Icon icon={ArrowRightIcon} size={14} />
                </Link>
              </Button>
            </div>
            <div className="grid gap-5 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <BlogCard key={p.slug} post={p} compact />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
