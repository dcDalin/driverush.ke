/**
 * The way from a signs lesson to the sign trainer, on its end card and on
 * its chapter's road test result (`lib/lesson/theory-drills.ts`): one
 * outlined card with a real sign from the chart, quiet under the card's
 * one main action. Its own chunk: the chart's sign data stays out of the
 * lesson player until a lesson with a drill ends.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { SignImage } from "~/components/brand/sign-image";
import { analytics } from "~/lib/analytics";
import type { DrillLink } from "~/lib/lesson/theory-drills";
import { signPageByCode } from "~/lib/road-sign-pages";

export function DrillCard({
  drill,
  from,
  className,
}: {
  drill: DrillLink;
  /** The lesson or road test it was offered on, for analytics. */
  from: string;
  className?: string;
}) {
  const sign = signPageByCode(drill.sign);
  return (
    <Item asChild variant="outline" className={cn("rounded-3xl", className)}>
      <Link
        to={drill.href}
        onClick={() => analytics.theoryDrillOpened({ from, to: drill.href })}
      >
        {sign ? (
          <SignImage
            sign={sign}
            className="size-12 shrink-0 rounded-[10px] ring-1 ring-line"
          />
        ) : null}
        <ItemContent className="text-left">
          <ItemTitle className="text-[17px]">{drill.title}</ItemTitle>
          <ItemDescription className="line-clamp-none">
            {drill.text}
          </ItemDescription>
        </ItemContent>
        <Icon icon={ChevronRightIcon} size={18} />
      </Link>
    </Item>
  );
}
