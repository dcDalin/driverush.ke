/**
 * The two sign trainers as a short list: name, where the learner has got to,
 * and one way in each. Home shows them as plain rows under the board. The
 * Signs page gives each a Start button, the first of them the main one.
 */

import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { signCounts } from "~/lib/pelican-progress";
import { usePracticeStreak } from "~/lib/practice-streak";
import { SIGN_GAMES } from "~/lib/road-signs";
import { SIGN_BRAND } from "~/lib/sign-credits";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { useSignProgress } from "~/lib/use-sign-progress";

export function SignTrainerList({
  buttons = false,
  className,
}: {
  /** Give each trainer its own Start button. Without it the row is the link. */
  buttons?: boolean;
  className?: string;
}) {
  const progress = useSignProgress();
  const streak = usePracticeStreak();
  return (
    <div className={className}>
      <ul className="m-0 grid list-none gap-3 p-0">
        {SIGN_GAMES.map((game, index) => {
          const saved = progress?.[game.slug] ?? {};
          const counts = signCounts(saved, Object.keys(saved));
          const started = counts.known + counts.learning > 0;
          const href = trainerHref(game.to, { go: true });
          const start = started ? "Continue" : `Start ${ROUND_SIZE} signs`;
          const body = (
            <>
              {/* Both marks sit in the same slot, so the titles line up. */}
              {game.slug === "pelican" ? (
                <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                  {/* Decoration inside the link: its name is the title's
                      words ("Pelican chart ..."), not the logo's. */}
                  <img
                    src={SIGN_BRAND.logo}
                    alt=""
                    width={SIGN_BRAND.logoWidth}
                    height={SIGN_BRAND.logoHeight}
                    // Lazy, so React does not preload it ahead of the
                    // page's own picture.
                    loading="lazy"
                    decoding="async"
                    className="block size-full object-contain"
                  />
                </span>
              ) : (
                <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-2xl border border-line bg-paper-2 text-ink">
                  <Icon icon={game.icon} size={22} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[17px] leading-tight font-semibold tracking-tight">
                  {game.title}
                </span>
                {/* Held as one skeleton line for a returning learner
                    until the progress is read (`sign-progress.css`). */}
                <span
                  data-signs-line={game.slug}
                  data-ready={progress ? "" : undefined}
                  className="mt-1 block text-[14px] leading-snug text-ink-3"
                >
                  {started
                    ? `${counts.known} known · ${counts.learning} learning${counts.due > 0 ? ` · ${counts.due} due` : ""}`
                    : game.blurb}
                </span>
              </span>
            </>
          );
          return (
            <li key={game.slug}>
              {buttons ? (
                <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-line bg-surface p-4 text-ink shadow-[0_3px_0_0_var(--color-paper-lip)]">
                  {body}
                  <Button
                    asChild
                    variant={index === 0 ? "rush" : "paper"}
                    className="w-full rounded-full sm:w-auto sm:min-w-40"
                  >
                    <Link
                      prefetch={linkPrefetch()}
                      to={href}
                      aria-label={`${game.title}: ${start}`}
                    >
                      {start}
                    </Link>
                  </Button>
                </div>
              ) : (
                // Named by what it shows (title and line) plus the action,
                // so voice control finds it by its visible words.
                <Link
                  prefetch={linkPrefetch()}
                  to={href}
                  className={cn(
                    "flex min-h-16 raised items-center gap-3 rounded-3xl border border-line bg-surface p-4 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush",
                  )}
                >
                  {body}
                  <span className="sr-only">{start}</span>
                  <Icon
                    icon={ChevronRightIcon}
                    size={18}
                    className="shrink-0 text-ink-3"
                  />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {/* Before the streak is read (a public page, drawn for a first
          visit): its line's place, shown only when the head script saw a
          live streak on this phone (`sign-progress.css`). */}
      {streak === null ? (
        <p
          aria-hidden
          data-streak-hold
          className="m-0 mt-3 h-[19.5px] items-center justify-center"
        >
          <span className="dr-skeleton block h-3 w-40 rounded-full bg-line" />
        </p>
      ) : null}
      {/* Only for returning learners, so a first visit stays all action. */}
      {streak && streak.days > 0 && (
        <p className="m-0 mt-3 text-center text-[13px] font-semibold text-ink-2">
          {streak.days} day{streak.days === 1 ? "" : "s"} in a row
          {!streak.practisedToday && (
            <span className="font-normal text-ink-3">
              {" "}
              · practise today to keep it
            </span>
          )}
        </p>
      )}
    </div>
  );
}
