/**
 * Every sign in one class, each linking to its own page, with buttons to drill
 * the class. Used inside the class guides' MDX, just before their sources.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import { SignCredit } from "~/components/brand/sign-credit";
import { SignImage } from "~/components/brand/sign-image";
import type { SignCategoryId } from "~/lib/image-focus";
import { hasSign3D, SIGN_PAGES, signPagePath } from "~/lib/road-sign-pages";
import { signClassPage } from "~/lib/sign-class-pages";
import { trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

export function ClassSigns({ category }: { category: SignCategoryId }) {
  const page = signClassPage(category)!;
  const signs = SIGN_PAGES.filter((s) => s.category === category);
  // The information signs have no 3D models: no button to a drill of none.
  const in3D = signs.some(hasSign3D);
  return (
    <section className="mt-12" aria-labelledby="class-signs">
      <h2
        id="class-signs"
        className="m-0 mb-4 font-headline text-[clamp(30px,4.2vw,40px)] leading-[1.08] font-normal tracking-tight text-ink"
      >
        All {signs.length} {page.name.toLowerCase()}
      </h2>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
          Drill this class
        </span>
        <Button variant="rush" size="sm" className="rounded-full" asChild>
          <Link
            prefetch={linkPrefetch()}
            to={trainerHref("/road-signs/pelican", {
              category: page.category,
              go: true,
            })}
          >
            On the chart
          </Link>
        </Button>
        {in3D && (
          <Button variant="paper" size="sm" className="rounded-full" asChild>
            <Link
              prefetch={linkPrefetch()}
              to={trainerHref("/road-signs/3d", {
                category: page.category,
                go: true,
              })}
            >
              In 3D
            </Link>
          </Button>
        )}
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {signs.map((sign) => (
          <li key={sign.id}>
            <Link
              prefetch={linkPrefetch()}
              to={signPagePath(sign)}
              className="grid h-full raised grid-cols-[56px_1fr] items-start gap-3 rounded-2xl border border-line bg-surface p-3 no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush"
            >
              <SignImage
                sign={sign}
                className="size-14 rounded-xl border border-line"
              />
              <span className="min-w-0">
                <span className="block font-display text-[15px] leading-tight font-semibold text-ink">
                  {sign.name}
                </span>
                <span className="mt-1 block text-[13.5px] leading-snug text-ink-3">
                  {sign.note}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <SignCredit className="mt-6" />
    </section>
  );
}
