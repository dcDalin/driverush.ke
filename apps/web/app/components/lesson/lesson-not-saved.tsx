/**
 * A lesson opened with no connection, on a phone that never saved it (a
 * first visit, or data saver on). Says what happened and what to do, in
 * place of the app's "road closed".
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  DownloadIcon,
  RefreshIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Spinner } from "@workspace/ui/components/ui/spinner";
import { Link, useRevalidator } from "react-router";

import { THEORY_PATH } from "~/content/theory/course";

export function LessonNotSaved() {
  const revalidator = useRevalidator();
  const trying = revalidator.state === "loading";
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
      <div className="grid w-full max-w-sm gap-4 rounded-soft border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-soft bg-paper-2 text-ink-2">
            <Icon icon={DownloadIcon} size={20} />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[19px] leading-tight font-bold text-ink">
              This lesson is not on your phone yet
            </h1>
            <p className="mt-1 mb-0 text-[14.5px] text-ink-2">
              You have no connection right now. Open the course once while you
              are online and every lesson is kept for next time.
            </p>
          </div>
        </div>
        <div className="grid gap-2">
          <Button
            variant="rush"
            className="min-h-12"
            disabled={trying}
            onClick={() => void revalidator.revalidate()}
          >
            {trying ? <Spinner /> : <Icon icon={RefreshIcon} size={16} />}
            Try again
          </Button>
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
