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
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
      <div className="grid w-full max-w-sm gap-4 rounded-soft border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-soft bg-paper-2 text-ink-2">
            <Icon icon={LockIcon} size={20} />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[19px] leading-tight font-bold text-ink">
              &ldquo;{title}&rdquo; needs a pass
            </h1>
            <p className="mt-1 mb-0 text-[14.5px] text-ink-2">
              Chapters 1 to {FREE_CHAPTERS}, and the first lesson of every
              chapter, are free. A pass opens every lesson, the whole board
              course and every mock test for 60 days, through your driving
              school or on your own.
            </p>
          </div>
        </div>
        <div className="grid gap-2">
          {session.status === "signed-in" ? (
            <Button asChild variant="rush" className="min-h-12">
              <Link to="/pass">
                Get a pass
                <Icon icon={ArrowRightIcon} size={16} />
              </Link>
            </Button>
          ) : (
            <Button
              variant="rush"
              className="min-h-12"
              onClick={() => showSignIn("account")}
            >
              Sign in to get a pass
            </Button>
          )}
          <Button asChild variant="paper" className="min-h-12">
            <Link to={THEORY_PATH} replace>
              Back to the course
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
