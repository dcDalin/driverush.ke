/**
 * The guide's list of driving schools with their own page. A school on
 * DriveRush shows its logo and its own tagline (from its profile, read by the
 * guide's loader); the others show their first location, as before. Each
 * row is a card you tap: the school's name is the link, stretched over it.
 */
import { Link, useRouteLoaderData } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ChevronRightIcon } from "~/components/brand/icons";
import { Badge } from "~/components/ui/badge";
import { DRIVING_SCHOOL_PAGES } from "~/lib/driving-school-pages";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import type { loader } from "~/routes/driving-schools-kenya";

export function DrivingSchoolList() {
  const data = useRouteLoaderData<typeof loader>(
    "routes/driving-schools-kenya",
  );
  const profiles = data?.profiles ?? {};
  return (
    <ul className="not-prose my-6 grid list-none gap-3 p-0 sm:grid-cols-2">
      {DRIVING_SCHOOL_PAGES.map((school) => {
        const own = school.schoolSlug ? profiles[school.schoolSlug] : undefined;
        return (
          <li
            key={school.slug}
            className="relative flex raised items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 lip-paper hover:border-ink/25 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rush"
          >
            {own?.logo ? (
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 ring-1 ring-line">
                <img
                  src={own.logo}
                  alt=""
                  className="max-h-full max-w-full object-contain"
                  loading="lazy"
                  crossOrigin="anonymous"
                />
              </span>
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <Link
                  prefetch={linkPrefetch()}
                  to={school.path}
                  className="font-display text-[16px] leading-snug font-semibold text-ink outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']"
                >
                  {school.name} fees
                </Link>
                {own ? (
                  <Badge variant="outline" className="rounded-full">
                    On DriveRush
                  </Badge>
                ) : null}
              </span>
              <span className="text-[14px] leading-snug text-ink-3">
                {own?.tagline ?? school.locations[0]}
              </span>
            </span>
            <Icon
              icon={ChevronRightIcon}
              size={18}
              className="shrink-0 text-ink-3"
            />
          </li>
        );
      })}
    </ul>
  );
}
