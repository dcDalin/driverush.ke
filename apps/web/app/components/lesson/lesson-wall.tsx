/**
 * Over a theory lesson that needs a pass (`theory-paywall.ts`): what the
 * learner has done, what is free and what a pass opens (`PassCompare`),
 * and the way to one (their school's pass first when one invited them).
 * Everyone here is signed in (owner, 2026-12-04: accounts are required).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { LockIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { Link } from "react-router";

import { PassCompare } from "~/components/pass/compare";
import { PassOfferButton } from "~/components/pass/offer-card";
import { THEORY_PATH } from "~/content/theory/course";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { emitEvent } from "~/lib/progress/events/emit";

export function LessonWall({
  lessonId,
  title,
}: {
  lessonId: string;
  title: string;
}) {
  const { done } = useTheoryProgress();
  React.useEffect(() => {
    emitEvent("paywall_seen", {
      level: lessonId,
      payload: { surface: "lesson" },
    });
  }, [lessonId]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10 sm:px-5">
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-kenya-gold text-kenya-gold-foreground shadow-[0_3px_0_0_var(--color-paper-lip)]">
          <Icon icon={LockIcon} size={24} />
        </span>
        <div className="flex flex-col gap-3">
          <h1 className="m-0 font-headline text-[clamp(32px,7vw,46px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic">
            &ldquo;{title}&rdquo; <em>needs a pass</em>
          </h1>
          <p className="m-0 text-[16px] leading-relaxed text-pretty text-ink-3">
            {done > 0
              ? `You've finished ${done} ${done === 1 ? "lesson" : "lessons"}. `
              : ""}
            The rest of the course opens with a pass, through your driving
            school or on your own.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3">
          <PassOfferButton surface="lesson_wall" legacy="lesson_wall" />
          <PassCompare compact className="w-full" />
          <Button asChild variant="quiet" className="self-center">
            <Link to={THEORY_PATH} replace>
              Back to the course
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
