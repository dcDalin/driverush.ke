/**
 * Every level as a card to pick from, unit by unit, with a strip on top to
 * jump to a unit. It is the levels page, and the same thing opens over the
 * game so a learner can move to any level without leaving it. The cards carry
 * no picture of the board: a picture showed the route to drive, which is the
 * answer the level asks for.
 *
 * All of it is in the server's HTML. What is done, and which level is next, is
 * filled in from this browser's saved progress once the page is running.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronRightIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge, type BadgeProps } from "@workspace/ui/components/ui/badge";
import { Progress } from "@workspace/ui/components/ui/progress";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { useSkipAhead } from "~/components/board/skip-ahead";
import { FreeBadge, PassBadge } from "~/components/pass/pass-badge";
import {
  type CourseProgress,
  KIND_LABEL,
  type Level,
  levelDone,
  type LevelKind,
  type LevelState,
  levelState,
  nextLevel,
  UNITS,
  type UnitState,
  unitState,
} from "~/lib/board/curriculum";
import { freeInUnit, levelFree } from "~/lib/board/paywall";
import { passHref, usePaywall } from "~/lib/board/use-paywall";
import { BOARD_PLAY_PATH, levelHref } from "~/lib/board-guides";
import { bestPercent } from "~/lib/learn/course-map";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { useCourseProgress } from "~/lib/use-course-progress";

const KIND_BADGE: Record<LevelKind, BadgeProps["variant"]> = {
  warmup: "rush",
  slides: "cream",
  lanes: "cream",
  watch: "cyan",
  lesson: "cream",
  drive: "rush",
  mock: "rush",
};

const EMPTY: CourseProgress = { learned: [], bestStars: {} };

/** The word under each card, so a state never rests on colour alone. */
const STATE_WORD: Record<LevelState, string> = {
  done: "Done",
  next: "Start",
  open: "Not done",
  locked: "Ahead",
};

/** The same, read out with the level's name. */
const STATE_SAID: Record<LevelState, string> = {
  done: "Done",
  next: "Next",
  open: "Not done",
  locked: "Ahead of you",
};

export function LevelCard({
  level,
  state,
  now,
  stars,
  pct = null,
  replace,
  onPick,
  onLocked,
  walled = false,
  free = false,
}: {
  level: Level;
  /** Needs a pass (`~/lib/board/use-paywall`): opens the pass page instead. */
  walled?: boolean;
  /** Say "Free" on it (the course map, for a learner without a pass). */
  free?: boolean;
  /** A drive's best score out of 100, once passed. */
  pct?: number | null;
  /** Before saved progress is read, every level shows as open. */
  state: LevelState;
  /** The level the game is on, when the picker is open over it. */
  now: boolean;
  stars: number;
  replace?: boolean;
  onPick?: (level: Level) => void;
  onLocked: (level: Level) => void;
}) {
  const mock = level.kind === "mock";
  const done = state === "done";
  const next = state === "next";
  const locked = state === "locked" && !walled;
  // No picture of the board: it gave the route away before the level began.
  return (
    <li className={cn(mock && "col-span-full")}>
      <Link
        // Behind the paywall, the level links to the pass itself: a real
        // link, so it can be opened, prefetched and read out as one.
        to={
          walled && !now
            ? passHref(level)
            : mock
              ? BOARD_PLAY_PATH
              : levelHref(level.id)
        }
        replace={replace && !(walled && !now)}
        prefetch={linkPrefetch()}
        data-level={level.id}
        data-state={state}
        aria-current={now ? "true" : next ? "step" : undefined}
        aria-label={
          mock
            ? undefined
            : `Level ${level.n}: ${level.title}. ${now ? "Playing now. " : ""}${walled ? "Needs a pass." : `${STATE_SAID[state]}.`}${free && !walled ? " Free." : ""}${pct != null && !walled ? ` Best ${pct}%.` : ""}`
        }
        onClick={(event) => {
          if (walled && !now) return;
          if (locked && !now) {
            event.preventDefault();
            onLocked(level);
            return;
          }
          onPick?.(level);
        }}
        className={cn(
          "group relative flex h-full min-h-[76px] raised items-center gap-3 rounded-2xl border p-3 text-ink no-underline outline-none",
          walled && !now
            ? "border-kenya-gold/70 bg-surface lip-paper hover:bg-paper-2 focus-visible:bg-paper-2"
            : next
              ? "border-2 border-rush bg-surface lip-rush hover:bg-paper-2 focus-visible:bg-paper-2"
              : done
                ? "border-success-line bg-state-done-soft lip-green hover:brightness-[0.98] focus-visible:brightness-[0.98]"
                : locked
                  ? "border-dashed border-line bg-surface lip-paper hover:bg-paper-2 focus-visible:bg-paper-2"
                  : "border-line bg-surface lip-tile hover:bg-paper-2 focus-visible:bg-paper-2",
          now &&
            "ring-[3px] ring-state-now ring-offset-2 ring-offset-background",
          "focus-visible:ring-2 focus-visible:ring-rush",
        )}
      >
        {/* The level's number, with its state on it. */}
        <span
          aria-hidden
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl font-display text-[16px] font-semibold tabular-nums",
            walled
              ? "bg-kenya-gold text-kenya-gold-foreground"
              : mock
                ? "bg-rush text-white"
                : done
                  ? "bg-state-done text-state-done-foreground"
                  : next
                    ? "bg-rush text-primary-foreground"
                    : locked
                      ? "bg-paper-2 text-ink-3"
                      : "bg-paper-2 text-ink",
          )}
        >
          {walled ? (
            <Icon icon={LockIcon} size={17} />
          ) : mock ? (
            <Icon icon={PlayIcon} size={18} />
          ) : done ? (
            <Icon icon={CheckIcon} size={20} />
          ) : locked ? (
            <Icon icon={LockIcon} size={17} />
          ) : (
            level.n
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1.5">
            {!mock && (done || locked || walled) && (
              <span
                aria-hidden
                className="text-[12px] font-semibold text-ink-3 tabular-nums"
              >
                {level.n}
              </span>
            )}
            <span
              className={cn(
                "block min-w-0 leading-snug font-semibold",
                mock
                  ? "font-display text-[17px] tracking-tight"
                  : "text-[14.5px]",
                (locked || walled) && "text-ink-2",
              )}
            >
              {mock ? "Mock test" : level.title}
            </span>
          </span>
          {mock && (
            <span className="block text-[13.5px] leading-snug text-ink-3">
              Five tasks picked for you, mixed from every unit. Take it any
              time.
            </span>
          )}
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge
              variant={KIND_BADGE[level.kind]}
              className={cn("border px-1.5", locked && "opacity-60")}
            >
              {KIND_LABEL[level.kind]}
            </Badge>
            {walled ? <PassBadge decorative /> : null}
            {free && !walled && !done ? <FreeBadge decorative /> : null}
            {!mock && !walled && (
              <span
                aria-hidden
                className={cn(
                  "text-[11px] font-semibold tracking-wider uppercase",
                  now
                    ? "text-state-now"
                    : done
                      ? "text-success-strong"
                      : next
                        ? "text-rush"
                        : "text-ink-3",
                )}
              >
                {now ? "Playing" : STATE_WORD[state]}
              </span>
            )}
            {level.kind === "drive" && stars > 0 && (
              <span
                role="img"
                aria-label={`Best: ${stars} of 3 stars${pct != null ? `, ${pct}%` : ""}`}
                className="inline-flex items-center gap-0.5"
              >
                {[1, 2, 3].map((n) => (
                  <Icon
                    key={n}
                    icon={StarIcon}
                    size={12}
                    className={n <= stars ? "text-kenya-gold" : "opacity-25"}
                  />
                ))}
                {pct != null ? (
                  <span className="ml-1 text-[11.5px] font-semibold text-ink-3 tabular-nums">
                    {pct}%
                  </span>
                ) : null}
              </span>
            )}
          </span>
        </span>
        {next && !now && (
          <Icon
            icon={ChevronRightIcon}
            size={20}
            aria-hidden
            className="shrink-0 text-rush transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        )}
      </Link>
    </li>
  );
}

/** What each look means, once, above the units. */
function StateKey({ pass }: { pass: boolean }) {
  const item =
    "inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-3";
  return (
    <p className="m-0 flex flex-wrap gap-x-4 gap-y-1.5" aria-hidden>
      <span className={item}>
        <span className="flex size-4 items-center justify-center rounded-[4px] bg-state-done text-state-done-foreground">
          <Icon icon={CheckIcon} size={11} />
        </span>
        Done
      </span>
      <span className={item}>
        <span className="size-4 rounded-[4px] border-2 border-rush bg-surface" />
        Next
      </span>
      <span className={item}>
        <span className="size-4 rounded-[4px] border border-line bg-surface" />
        Not done
      </span>
      <span className={item}>
        <span className="flex size-4 items-center justify-center rounded-[4px] border border-dashed border-line bg-paper-2 text-ink-3">
          <Icon icon={LockIcon} size={11} />
        </span>
        Ahead
      </span>
      {pass ? (
        <span className={item}>
          <span className="flex size-4 items-center justify-center rounded-[4px] bg-kenya-gold text-kenya-gold-foreground">
            <Icon icon={LockIcon} size={11} />
          </span>
          Needs a pass
        </span>
      ) : null}
    </p>
  );
}

export function LevelPicker({
  current,
  replace,
  onPick,
  reveal = false,
  stripClassName,
  showFree = false,
  className,
}: {
  /** The level the game is on, when the picker is open over it. */
  current?: string;
  /** Picking a level takes the place of this page in the history. */
  replace?: boolean;
  onPick?: (level: Level) => void;
  /** Bring the level the learner is on into view when it opens. */
  reveal?: boolean;
  /** Where the unit strip sticks: under the site's bar, or at the top of a sheet. */
  stripClassName?: string;
  /** Mark the free levels too (where a learner weighs free and paid). */
  showFree?: boolean;
  className?: string;
}) {
  const saved = useCourseProgress();
  const next = nextLevel(saved ?? EMPTY);
  const root = React.useRef<HTMLDivElement>(null);
  const inGame = current != null;
  const paywall = usePaywall();
  /** Locks show: passes are on sale and this learner has none. */
  const walls = paywall.ready && !paywall.full;
  const skip = useSkipAhead({
    next,
    replace,
    surface: inGame ? "levels_sheet" : "levels_page",
    onGo: onPick,
  });

  // Open on the level the learner is at, not on level 1 every time. Once, and
  // never over an address that already points at a unit.
  const target = current ?? (saved && next.n > 1 ? next.id : null);
  const revealed = React.useRef(false);
  React.useEffect(() => {
    if (!reveal || revealed.current || !target) return;
    if (!current && window.location.hash) return;
    revealed.current = true;
    root.current
      ?.querySelector(`[data-level="${CSS.escape(target)}"]`)
      ?.scrollIntoView({ block: "center" });
  }, [reveal, target, current]);

  const jump = (event: React.MouseEvent, id: string) => {
    // Moved by hand, so the game's own address is left alone.
    event.preventDefault();
    root.current
      ?.querySelector(`#unit-${CSS.escape(id)}`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <div ref={root} className={cn("grid gap-12", className)}>
      <div
        className={cn(
          "sticky z-10 -mx-1 grid gap-2 bg-background px-1 py-2",
          stripClassName ?? "top-0",
        )}
      >
        <nav
          aria-label="Units"
          className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {UNITS.map((unit, i) => {
            const count = saved
              ? unit.levels.filter((l) => levelDone(l, saved)).length
              : 0;
            const mock = unit.id === "mock";
            const state: UnitState = saved ? unitState(unit, saved) : "open";
            return (
              <a
                key={unit.id}
                href={`#unit-${unit.id}`}
                onClick={(event) => jump(event, unit.id)}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold no-underline transition-colors outline-none hover:bg-paper-2 focus-visible:bg-paper-2",
                  state === "done"
                    ? "border-success-line bg-state-done-soft text-ink"
                    : state === "current"
                      ? "border-rush bg-surface text-rush"
                      : state === "locked"
                        ? "border-dashed border-line bg-surface text-ink-3"
                        : "border-line bg-surface text-ink",
                )}
              >
                {!mock &&
                  (state === "done" ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-state-done text-state-done-foreground">
                      <Icon icon={CheckIcon} size={10} />
                      <span className="sr-only">Done:</span>
                    </span>
                  ) : state === "locked" ? (
                    <Icon icon={LockIcon} size={13} />
                  ) : (
                    <span className="text-[12px] tabular-nums opacity-70">
                      {i + 1}
                    </span>
                  ))}
                <span className="whitespace-nowrap">{unit.title}</span>
                {!mock && saved && (
                  <span
                    className={cn(
                      "text-[12px] tabular-nums",
                      state === "done"
                        ? "text-success-strong"
                        : state === "current"
                          ? "opacity-80"
                          : "text-ink-3",
                    )}
                  >
                    {count}/{unit.levels.length}
                  </span>
                )}
              </a>
            );
          })}
        </nav>
        {saved && <StateKey pass={walls} />}
      </div>

      {UNITS.map((unit, i) => {
        const mock = unit.id === "mock";
        const count = saved
          ? unit.levels.filter((l) => levelDone(l, saved)).length
          : 0;
        return (
          <section
            key={unit.id}
            id={`unit-${unit.id}`}
            aria-labelledby={`unit-${unit.id}-title`}
            className="scroll-mt-40"
          >
            {!mock && (
              <header className="mb-5">
                <p className="m-0 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                  Unit {i + 1} · {unit.levels.length} levels
                  {walls ? (
                    <span data-unit-free>
                      {" · "}
                      {freeInUnit(unit.id) === unit.levels.length
                        ? "All free"
                        : `${freeInUnit(unit.id)} of ${unit.levels.length} free`}
                    </span>
                  ) : null}
                </p>
                <h2
                  id={`unit-${unit.id}-title`}
                  className="m-0 mt-1 font-headline text-[clamp(28px,3.6vw,36px)] leading-[1.1] font-normal tracking-tight text-ink"
                >
                  {unit.title}
                </h2>
                <p className="m-0 mt-1.5 text-[15px] leading-snug text-ink-3">
                  {unit.blurb}
                </p>
                {saved && (
                  <div className="mt-2 flex max-w-sm items-center gap-2.5">
                    <Progress
                      value={(count / unit.levels.length) * 100}
                      tone="green"
                      showTicks={false}
                      aria-label={`${unit.title}: levels done`}
                      className="h-1.5 flex-1"
                    />
                    <span className="shrink-0 text-[12px] font-semibold text-ink-3 tabular-nums">
                      {count} of {unit.levels.length} done
                    </span>
                  </div>
                )}
              </header>
            )}
            {mock && (
              <h2 id={`unit-${unit.id}-title`} className="sr-only">
                Mock test
              </h2>
            )}
            <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {unit.levels.map((level) => (
                <LevelCard
                  key={level.id}
                  level={level}
                  state={saved ? levelState(level, saved) : "open"}
                  now={level.id === current}
                  stars={
                    saved && level.kind === "drive"
                      ? (saved.bestStars[level.challenge] ?? 0)
                      : 0
                  }
                  pct={
                    level.kind === "drive"
                      ? bestPercent(saved, level.challenge)
                      : null
                  }
                  replace={replace}
                  onPick={onPick}
                  onLocked={skip.ask}
                  walled={paywall.walled(level)}
                  free={showFree && walls && levelFree(level)}
                />
              ))}
            </ol>
          </section>
        );
      })}
      {skip.dialog}
    </div>
  );
}
