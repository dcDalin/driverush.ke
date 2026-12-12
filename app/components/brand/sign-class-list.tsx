/**
 * All the trainers' signs, by class: a real crop off the chart, its name and what
 * to do about it, each class with links to drill just that class. The list is in
 * the server's HTML so search engines can read it, and native <details> keeps it
 * collapsed without JS. Status badges arrive after hydration.
 *
 * Each class is a soft card that opens (`ClassFold`), the clean look (owner,
 * 2026-12-03), not the shared accordion's rush band.
 */
import type * as React from "react";
import { Link } from "react-router";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { regionSpriteStyle, SIGN_CATEGORIES } from "~/lib/image-focus";
import { isDue, MASTERED_BOX, type SignProgress } from "~/lib/pelican-progress";
import {
  CHART_SRC,
  hasSign3D,
  SIGN_PAGES,
  signPagePath,
} from "~/lib/road-sign-pages";
import { signClassPage } from "~/lib/sign-class-pages";
import { trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { useSignProgress } from "~/lib/use-sign-progress";
import { cn } from "~/lib/utils";

const THUMB_PAD = 0;

/** Classes that actually have signs, in the chart's order. */
const CLASSES = SIGN_CATEGORIES.map((category) => ({
  category,
  signs: SIGN_PAGES.filter((s) => s.category === category.id),
})).filter((c) => c.signs.length > 0);

function SignStatus({ entry }: { entry: SignProgress[string] | undefined }) {
  if (!entry) return null;
  if (isDue(entry)) return <Badge variant="amber">Due</Badge>;
  return entry.box >= MASTERED_BOX ? (
    <Badge variant="green">Known</Badge>
  ) : (
    <Badge variant="outline">Learning</Badge>
  );
}

/** One class, folded: a soft card whose summary opens it (native <details>). */
export function ClassFold({
  summary,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"details">, "title"> & {
  summary: React.ReactNode;
}) {
  return (
    <details
      className={cn(
        "group/class overflow-hidden rounded-3xl border border-line bg-surface",
        className,
      )}
      {...props}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-display text-[16px] font-semibold text-ink outline-none hover:bg-paper-2 focus-visible:bg-paper-2 [&::-webkit-details-marker]:hidden">
        {summary}
        <span
          aria-hidden
          className="shrink-0 text-[22px] leading-none font-semibold text-rush before:content-['+'] group-open/class:before:content-['−']"
        />
      </summary>
      <div className="px-3 pt-1 pb-4 sm:px-5 sm:pb-5">{children}</div>
    </details>
  );
}

export function SignClassList() {
  const progress = useSignProgress();
  return (
    <div className="grid gap-3">
      {CLASSES.map(({ category, signs }, index) => (
        <ClassFold
          key={category.id}
          open={index === 0}
          summary={
            <>
              <span
                aria-hidden
                className="size-8 shrink-0 rounded-lg border border-line bg-white"
                style={regionSpriteStyle(signs[0]!.crop, CHART_SRC, THUMB_PAD)}
              />
              <span className="min-w-0 flex-1">{category.label}</span>
              <span className="shrink-0 text-[13px] font-normal text-ink-3 tabular-nums">
                {signs.length} signs
              </span>
            </>
          }
        >
          <div id={category.id} className="scroll-mt-20">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                Drill this class
              </span>
              <Button
                variant="paper"
                size="sm"
                className="rounded-full"
                asChild
              >
                <Link
                  prefetch={linkPrefetch()}
                  to={trainerHref("/road-signs/pelican", {
                    category: category.id,
                    go: true,
                  })}
                >
                  On the chart
                </Link>
              </Button>
              {/* The information signs have no 3D models yet. */}
              {signs.some((sign) => hasSign3D(sign)) && (
                <Button
                  variant="paper"
                  size="sm"
                  className="rounded-full"
                  asChild
                >
                  <Link
                    prefetch={linkPrefetch()}
                    to={trainerHref("/road-signs/3d", {
                      category: category.id,
                      go: true,
                    })}
                  >
                    In 3D
                  </Link>
                </Button>
              )}
              {signClassPage(category.id) && (
                <Link
                  prefetch={linkPrefetch()}
                  to={signClassPage(category.id)!.path}
                  className="ml-auto font-sans text-[13px] font-semibold text-rush hover:underline"
                >
                  Read the guide
                </Link>
              )}
            </div>
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
              {signs.map((sign) => (
                <li
                  key={sign.id}
                  className="dr-skip-offscreen grid grid-cols-[64px_1fr] items-start gap-3 rounded-2xl border border-line bg-paper p-3"
                >
                  <div
                    role="img"
                    aria-label={`Road sign: ${sign.name}`}
                    className="size-16 rounded-xl border border-line bg-white"
                    style={regionSpriteStyle(sign.crop, CHART_SRC, THUMB_PAD)}
                  />
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        prefetch={linkPrefetch()}
                        to={signPagePath(sign)}
                        className="font-display text-[15px] leading-tight font-semibold text-ink underline-offset-2 hover:text-rush hover:underline"
                      >
                        {sign.name}
                      </Link>
                      <SignStatus entry={progress?.pelican[sign.id]} />
                    </div>
                    {sign.note && (
                      <p className="m-0 mt-1 text-[13.5px] leading-snug text-ink-3">
                        {sign.note}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </ClassFold>
      ))}
    </div>
  );
}
