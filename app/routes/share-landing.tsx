/**
 * `/s` — where every shared achievement link lands.
 *
 * Three jobs, in order of importance:
 *
 *  1. **Never dead-end.** Chat apps clip URLs, people retype them, and old
 *     links outlive the format that made them. Any payload we can't read
 *     renders a friendly card with real entry points instead of a 404, and
 *     that path is the default, not the exception (see `resolveShare`).
 *  2. **Say something in the preview.** The loader resolves the payload on the
 *     server so `meta()` can put the actual claim into the `og:` tags. A
 *     WhatsApp forward shows "They recalled 10 signs…", not a generic site card.
 *  3. **Convert.** One primary button, aimed at the exact thing the sharer
 *     did, with no signup in the way.
 *
 * `noindex, follow`: these are parameterised, near-duplicate pages that would
 * only dilute the real content in search, but the links out of them should
 * still pass equity.
 */
import * as React from "react";
import { Link } from "react-router";

import { SignIcon } from "~/components/brand/art/sign-glyphs";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, ChevronRightIcon } from "~/components/brand/icons";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { PageHero } from "~/components/page/page-hero";
import { PageSection } from "~/components/page/page-section";
import { Button } from "~/components/ui/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "~/components/ui/item";
import { analytics } from "~/lib/analytics";
import { OG_CARDS, OG_HEIGHT, OG_WIDTH, ogCardPath } from "~/lib/og-cards";
import { SIGN_GAMES } from "~/lib/road-signs";
import { resolveShare, SHARE_OG_CARD, shareLandingMeta } from "~/lib/share";
import { absUrl, SITE } from "~/lib/site";

import type { Route } from "./+types/share-landing";

export function loader({ url }: Route.LoaderArgs) {
  const params = url.searchParams;
  return { resolved: resolveShare(params) };
}

export function meta({ loaderData: data }: Route.MetaArgs) {
  const resolved = data?.resolved;
  const { title, description } = shareLandingMeta(
    resolved ?? {
      valid: false,
      kind: "unknown",
      headline: "",
      detail: SITE.description,
      ctaHref: "/",
      ctaLabel: "",
    },
  );
  // The card matches what was shared: a Pelican run previews sign artwork, a
  // 3D run previews the models. Falls back to the site card when the payload
  // couldn't be read.
  const cardId = SHARE_OG_CARD[resolved?.kind ?? "unknown"] ?? "default";
  const card = OG_CARDS.find((c) => c.id === cardId);
  const ogImage = absUrl(ogCardPath(cardId));
  return [
    { title },
    { name: "description", content: description },
    { name: "robots", content: "noindex, follow" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:image", content: ogImage },
    { property: "og:image:width", content: String(OG_WIDTH) },
    { property: "og:image:height", content: String(OG_HEIGHT) },
    ...(card ? [{ property: "og:image:alt", content: card.alt }] : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: ogImage },
    // X reads its own alt tag, not Open Graph's.
    ...(card ? [{ name: "twitter:image:alt", content: card.alt }] : []),
  ];
}

export default function ShareLanding({ loaderData }: Route.ComponentProps) {
  const { resolved } = loaderData;

  React.useEffect(() => {
    analytics.shareLandingViewed({
      kind: resolved.kind,
      valid: resolved.valid,
    });
  }, [resolved.kind, resolved.valid]);

  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <PageHero
          size="md"
          eyebrow={
            <span className="flex flex-col items-center gap-5">
              {resolved.valid && <SignIcon name="finish" size={64} />}
              {resolved.valid ? "Shared with you" : "Sent to you"}
            </span>
          }
          title={resolved.headline}
          lede={resolved.detail}
          actions={
            <>
              <Button
                variant="rush"
                size="lg"
                asChild
                className="rounded-full max-sm:w-full"
              >
                <Link to={resolved.ctaHref}>
                  {resolved.ctaLabel}
                  <Icon icon={ArrowRightIcon} size={16} />
                </Link>
              </Button>
              <Button variant="quiet" size="lg" asChild>
                <Link to="/">See what DriveRush is</Link>
              </Button>
            </>
          }
        />

        {/* Every landing, valid or not, offers the full set of front doors.
            A broken payload should still leave someone with somewhere to go. */}
        <PageSection
          title={
            <>
              Free, <em>no signup</em>
            </>
          }
          className="pt-4 sm:pt-6"
        >
          <ul className="m-0 grid list-none gap-3 p-0 sm:gap-4 md:grid-cols-3">
            {ENTRY_POINTS.map((e) => (
              <li key={e.href} className="flex">
                <Item
                  asChild
                  variant="outline"
                  className="flex-nowrap items-start rounded-2xl p-5 lip-paper hover:border-ink/25"
                >
                  <Link to={e.href}>
                    <ItemContent>
                      <ItemTitle className="font-display text-[16.5px]">
                        {e.title}
                      </ItemTitle>
                      <ItemDescription className="mt-1 text-[14px] leading-relaxed">
                        {e.blurb}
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
        </PageSection>
      </main>
      <SiteFooter />
    </>
  );
}

const ENTRY_POINTS = [
  {
    href: "/model-town-board",
    title: "Model Town Board",
    blurb:
      "Learn the lanes and the roundabout level by level, then drive them.",
  },
  ...SIGN_GAMES.map((game) => ({
    href: game.to,
    title: game.title,
    blurb: game.blurb,
  })),
];
