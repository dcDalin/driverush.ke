/**
 * One part of a page that streams in (owner, 2026-12-05: fast first loads).
 * The loader hands back a `stream()`ed read (`~/lib/stream`); this shows the
 * part's skeleton until it arrives, then the part. A read that failed shows
 * a small "Couldn't load this" with Try again (the page's loaders run
 * again) in the part's own place: the rest of the page stays.
 *
 *     <Streamed resolve={data.students} fallback={<SkeletonRows rows={6} />}>
 *       {(students) => <Roster students={students} />}
 *     </Streamed>
 *
 * React Router's `<Await>` in a `<Suspense>`: on the server the skeleton
 * goes out with the page and the part follows in the same response.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { RefreshIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Await, useRevalidator } from "react-router";

import type { Settled } from "~/lib/stream";

export function Streamed<T>({
  resolve,
  fallback,
  error,
  children,
}: {
  resolve: Promise<Settled<T>> | Settled<T>;
  /** The skeleton, the size of what replaces it. */
  fallback: React.ReactNode;
  /** What shows if the read failed (the default: `StreamError`). */
  error?: React.ReactNode;
  children: (value: T) => React.ReactNode;
}) {
  return (
    <React.Suspense fallback={fallback}>
      <Await resolve={resolve} errorElement={error ?? <StreamError />}>
        {(read: Settled<T>) =>
          read.ok ? children(read.value) : (error ?? <StreamError />)
        }
      </Await>
    </React.Suspense>
  );
}

/** A part that could not be read: say so in its place, and offer a retry. */
export function StreamError({
  label = "Couldn't load this.",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const revalidator = useRevalidator();
  const busy = revalidator.state === "loading";
  return (
    <div
      role="alert"
      data-stream-error
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface px-4 py-3 text-[14px] text-ink-2",
        className,
      )}
    >
      <span>{label}</span>
      <Button
        type="button"
        variant="paper"
        size="sm"
        className="rounded-full"
        isLoading={busy}
        onClick={() => void revalidator.revalidate()}
      >
        {busy ? null : <Icon icon={RefreshIcon} size={14} />}
        Try again
      </Button>
    </div>
  );
}
