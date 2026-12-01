/**
 * The school behind the car on the road, as a card: the car as it really
 * looks in their paint (the board's own render), their name, and the way to
 * book lessons with them. For a learner on a school's pass it is their
 * school; for everyone else the sponsoring schools take turns, one a visit.
 * Shown once per visit to the counters (`sponsorShown`).
 */
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { ArrowOutIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { useEntitlement } from "~/lib/auth/entitlement";
import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorLinkClicked, sponsorShown } from "~/lib/board/sponsor-visit";
import { cn } from "~/lib/utils";

export function SchoolCarCard({
  sponsor,
  className,
}: {
  sponsor: Sponsor | null;
  className?: string;
}) {
  const entitlement = useEntitlement();
  React.useEffect(() => sponsorShown(sponsor, "path"), [sponsor]);
  if (!sponsor) return null;
  const own =
    entitlement?.tier === "school" && entitlement.school_slug === sponsor.id;
  const car =
    sponsor.thumbs.hatchback ??
    sponsor.thumbs.saloon ??
    Object.values(sponsor.thumbs)[0];

  return (
    <section
      aria-label={`The car on the road: ${sponsor.school}`}
      className={cn(
        "overflow-hidden rounded-soft border border-line bg-surface",
        className,
      )}
    >
      <span
        aria-hidden
        className="block h-1.5"
        style={{ background: sponsor.colors.paint }}
      />
      <div className="flex items-center gap-3 p-4">
        {car ? (
          <img
            src={car}
            alt={`A learner's car in ${sponsor.school}'s colours`}
            width={320}
            height={166}
            loading="lazy"
            decoding="async"
            className="h-auto w-32 shrink-0"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[11px] font-bold tracking-[0.12em] text-ink-3 uppercase">
            {own ? "Your school" : "Your car today"}
          </p>
          <p className="m-0 mt-0.5 text-[16px] leading-tight font-bold text-ink">
            {sponsor.school}
          </p>
          {sponsor.url ? (
            <Button
              asChild
              variant="quiet-rush"
              size="sm"
              className="mt-1.5 h-auto"
            >
              <a
                href={sponsor.url}
                target="_blank"
                rel="noopener"
                onClick={() => sponsorLinkClicked(sponsor, "path")}
              >
                Book lessons
                <Icon icon={ArrowOutIcon} size={14} />
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
