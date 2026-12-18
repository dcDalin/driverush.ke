/**
 * The guide's list of driving schools with their own page: the ones we
 * researched, then the schools on DriveRush fully set up (owner,
 * 2026-12-16). A school on DriveRush shows its logo and its own tagline
 * (read by the guide's loader); the others show their first location. Each
 * row is a card you tap: the school's name is the link, stretched over it.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Link, useRouteLoaderData } from "react-router";

import { linkPrefetch } from "~/lib/ui/link-prefetch";
import type { loader } from "~/routes/driving-schools-kenya";

export function DrivingSchoolList() {
  const data = useRouteLoaderData<typeof loader>(
    "routes/driving-schools-kenya",
  );
  const schools = data?.schools ?? [];
  return (
    <ul className="not-prose my-6 grid list-none gap-3 p-0 sm:grid-cols-2">
      {schools.map((school) => (
        <li
          key={school.slug}
          className="relative flex raised items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 lip-paper hover:border-ink/25 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rush"
        >
          {school.logo ? (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 ring-1 ring-line">
              <img
                src={school.logo}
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
                {school.fees ? `${school.name} fees` : school.name}
              </Link>
              {school.onDriveRush ? (
                <Badge variant="outline" className="rounded-full">
                  On DriveRush
                </Badge>
              ) : null}
            </span>
            {school.line ? (
              <span className="text-[14px] leading-snug text-ink-3">
                {school.line}
              </span>
            ) : null}
          </span>
          <Icon
            icon={ChevronRightIcon}
            size={18}
            className="shrink-0 text-ink-3"
          />
        </li>
      ))}
    </ul>
  );
}
