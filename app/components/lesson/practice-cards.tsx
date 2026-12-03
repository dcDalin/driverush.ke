/**
 * Review and Mistakes, one tap away (`review.ts`): how many questions are
 * due again, how many still to put right. Review waits until there are
 * enough questions met to make one. On the Theory page and on home.
 */
import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ChevronRightIcon,
  RefreshIcon,
  WarningIcon,
} from "~/components/brand/icons";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "~/components/ui/item";
import { MISTAKES_PATH, REVIEW_PATH } from "~/content/theory/course";
import { REVIEW_MIN, reviewCounts } from "~/lib/lesson/review";
import { REVIEW_BLOCKS } from "~/lib/lesson/review-blocks.gen";
import { useTheoryStore } from "~/lib/lesson/theory-store";
import { cn } from "~/lib/utils";

export function PracticeCards({ className }: { className?: string } = {}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const lessons = useTheoryStore((s) => s.lessons);
  const skills = useTheoryStore((s) => s.skills);
  const mistakes = useTheoryStore((s) => s.mistakes);
  const counts = React.useMemo(
    () =>
      reviewCounts(REVIEW_BLOCKS, { lessons, skills, mistakes }, Date.now()),
    [lessons, skills, mistakes],
  );
  // A mistake right first time today waits for a second day: it is half
  // put right, and the card says so.
  const fixing = React.useMemo(() => {
    const live = new Set(REVIEW_BLOCKS.map((b) => `${b.lesson}/${b.block}`));
    let todo = 0;
    let once = 0;
    for (const [key, m] of Object.entries(mistakes)) {
      if (m.cleared || !live.has(key)) continue;
      if (m.right.length > 0) once += 1;
      else todo += 1;
    }
    return { todo, once };
  }, [mistakes]);
  if (!mounted || (counts.met < REVIEW_MIN && counts.mistakes === 0)) {
    return null;
  }
  return (
    <div className={cn("mt-8 grid gap-3 sm:grid-cols-2", className)}>
      {counts.met >= REVIEW_MIN ? (
        <Item asChild variant="outline" className="rounded-3xl">
          <Link to={REVIEW_PATH}>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-state-now-soft text-state-now">
              <Icon icon={RefreshIcon} size={18} />
            </span>
            <ItemContent>
              <ItemTitle className="text-[17px]">Review</ItemTitle>
              <ItemDescription>
                {counts.due > 0
                  ? `${counts.due} ${counts.due === 1 ? "question is" : "questions are"} due again`
                  : "Three minutes on your weakest skills"}
              </ItemDescription>
            </ItemContent>
            <Icon icon={ChevronRightIcon} size={18} />
          </Link>
        </Item>
      ) : null}
      {counts.mistakes > 0 ? (
        <Item asChild variant="outline" className="rounded-3xl">
          <Link to={MISTAKES_PATH}>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-danger-strong">
              <Icon icon={WarningIcon} size={18} />
            </span>
            <ItemContent>
              <ItemTitle className="text-[17px]">Mistakes</ItemTitle>
              <ItemDescription>{mistakeLine(fixing)}</ItemDescription>
            </ItemContent>
            <Icon icon={ChevronRightIcon} size={18} />
          </Link>
        </Item>
      ) : null}
    </div>
  );
}

/** "3 to put right, 2 fixed once", or "2 fixed today: back tomorrow". */
function mistakeLine({ todo, once }: { todo: number; once: number }) {
  if (todo === 0) {
    return `${once} fixed today. Get ${once === 1 ? "it" : "them"} right again tomorrow to lock ${once === 1 ? "it" : "them"} in.`;
  }
  return once > 0
    ? `${todo} to put right, ${once} fixed once (again tomorrow locks ${once === 1 ? "it" : "them"} in)`
    : `${todo} to put right`;
}
