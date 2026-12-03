/**
 * Over a theory lesson that needs a pass (`theory-paywall.ts`): what is free,
 * what a pass opens, and the way to one (or to sign in first).
 */
import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, LockIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { THEORY_PATH } from "~/content/theory/course";
import { useSession } from "~/lib/auth/session";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import { FREE_CHAPTERS } from "~/lib/lesson/theory-paywall";
import { emitEvent } from "~/lib/progress/events/emit";

export function LessonWall({
  lessonId,
  title,
}: {
  lessonId: string;
  title: string;
}) {
  const session = useSession();
  const showSignIn = useSignInSheet((s) => s.show);
  React.useEffect(() => {
    emitEvent("paywall_seen", {
      level: lessonId,
      payload: { surface: "lesson" },
    });
  }, [lessonId]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-5 py-12">
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-full border border-line bg-surface text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)]">
          <Icon icon={LockIcon} size={24} />
        </span>
        <div className="flex flex-col gap-3">
          <h1 className="m-0 font-headline text-[clamp(34px,7vw,46px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic">
            &ldquo;{title}&rdquo; <em>needs a pass</em>
          </h1>
          <p className="m-0 text-[16px] leading-relaxed text-pretty text-ink-3">
            Chapters 1 to {FREE_CHAPTERS}, and the first lesson of every
            chapter, are free. A pass opens every lesson, the whole board course
            and every mock test for 60 days, through your driving school or on
            your own.
          </p>
        </div>
        <div className="flex w-full max-w-sm flex-col gap-3">
          {session.status === "signed-in" ? (
            <Button asChild variant="rush" size="xl">
              <Link to="/pass">
                Get a pass
                <Icon icon={ArrowRightIcon} size={16} />
              </Link>
            </Button>
          ) : (
            <Button
              variant="rush"
              size="xl"
              onClick={() => showSignIn("account")}
            >
              Sign in to get a pass
            </Button>
          )}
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
