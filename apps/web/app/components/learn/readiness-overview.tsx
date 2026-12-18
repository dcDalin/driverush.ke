/**
 * "Ready for your NTSA test?" at the top of the course map (owner,
 * 2026-12-05): one ring for the whole course, a word on where the learner
 * stands, one button to the thing that moves it most, then the three parts
 * the test asks about (the board, the road signs, theory), each with its
 * bar and a tick once ready, and the mock test and test day underneath.
 *
 * The sums are `~/lib/learn/readiness.ts`; everything is read from the
 * phone's stores once the page runs (the page has no loader), so until
 * then the card holds its place with the traffic-light loader.
 */
import "./learn.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  BookIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  type IconDef,
  PelicanIcon,
  RoadIcon,
  TrophyIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Progress } from "@workspace/ui/components/ui/progress";
import { SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { CountUp } from "~/components/motion/count-up";
import { THEORY_SKILLS } from "~/content/theory/skills";
import {
  COURSE_LEVELS,
  type CourseProgress,
  doneCount,
  MOCK_LEVEL_ID,
  nextLevel,
} from "~/lib/board/curriculum";
import { levelHref } from "~/lib/board-guides";
import {
  type PartId,
  STAGE_LABEL,
  type TestReadiness,
  testReadiness,
} from "~/lib/learn/readiness";
import type { Stop } from "~/lib/lesson/course-progress";
import { READY_BOX, theoryReadiness } from "~/lib/lesson/theory-readiness";
import type { SkillBoxes } from "~/lib/lesson/theory-store";
import { stagger } from "~/lib/motion";
import { isMastered, type SignProgress } from "~/lib/pelican-progress";
import { SIGN_COUNT, SIGN_GAMES, SIGN_IDS } from "~/lib/road-signs";
import { daysLeft, today, useTestRecord } from "~/lib/test-date";
import { useSignProgress } from "~/lib/use-sign-progress";

import { PART_NAMES, READINESS_CARD, READINESS_EYEBROW } from "./learn-frames";
import { ReadinessSkeleton } from "./learn-skeleton";

const SKILL_IDS = THEORY_SKILLS.map((s) => s.id);

const PART: Record<PartId, { name: string; icon: IconDef; anchor: string }> = {
  board: { name: PART_NAMES.board, icon: RoadIcon, anchor: "#learn-board" },
  signs: { name: PART_NAMES.signs, icon: PelicanIcon, anchor: "#learn-signs" },
  theory: { name: PART_NAMES.theory, icon: BookIcon, anchor: "#learn-theory" },
};

/** Signs known in either trainer. */
function signsKnown(
  progress: Record<"pelican" | "3d", SignProgress> | null,
): number {
  if (!progress) return 0;
  return SIGN_IDS.filter(
    (id) => isMastered(progress.pelican, id) || isMastered(progress["3d"], id),
  ).length;
}

type Next = { label: string; to: string };

function stopTitle(stop: Stop): string {
  return stop.kind === "lesson"
    ? stop.lesson.title
    : `${stop.chapter.title} road test`;
}

export function ReadinessOverview({
  board,
  theoryNext,
  lessonsDone,
  lessonsTotal,
  theoryReady,
  skills,
  totals,
  className,
}: {
  board: CourseProgress | null;
  theoryNext: Stop | null;
  lessonsDone: number;
  lessonsTotal: number;
  theoryReady: boolean;
  /** Each theory skill's review box (`useTheoryProgress().skills`). */
  skills: SkillBoxes;
  /** The course map's totals line ("You've done 14 · 52 to go"). */
  totals: string | null;
  className?: string;
}) {
  const signs = useSignProgress();
  const [record] = useTestRecord();

  const ready = board !== null && signs !== null && theoryReady;
  const known = signsKnown(signs);
  const skillsStrong = SKILL_IDS.filter(
    (id) => (skills[id]?.box ?? 0) >= READY_BOX,
  ).length;
  const result = React.useMemo(
    () =>
      board && ready
        ? testReadiness({
            board,
            signs: { known, total: SIGN_COUNT },
            theory: theoryReadiness(skills, SKILL_IDS),
          })
        : null,
    [board, ready, known, skills],
  );

  if (!result || !board) {
    return (
      <SkeletonGroup label="Reading your progress" className={className}>
        <ReadinessSkeleton />
      </SkeletonGroup>
    );
  }

  const boardNext = nextLevel(board);
  const signsNext =
    SIGN_GAMES.map((game) => ({
      game,
      known: signs
        ? SIGN_IDS.filter((id) =>
            isMastered(signs[game.slug === "3d" ? "3d" : "pelican"], id),
          ).length
        : 0,
    })).sort((a, b) => a.known - b.known)[0]?.game ?? null;
  const nextOf: Record<PartId | "mock", Next | null> = {
    board:
      boardNext.kind === "mock"
        ? null
        : { label: boardNext.title, to: levelHref(boardNext.id) },
    signs: signsNext ? { label: signsNext.title, to: signsNext.to } : null,
    theory: theoryNext
      ? { label: stopTitle(theoryNext), to: theoryNext.href }
      : null,
    mock: { label: "The mock test", to: levelHref(MOCK_LEVEL_ID) },
  };
  const main =
    (result.focus ? nextOf[result.focus] : null) ?? nextOf.mock ?? null;

  const details: Record<PartId, string> = {
    board: `${doneCount(board)} of ${COURSE_LEVELS.length} levels`,
    signs: `${known} of ${SIGN_COUNT} signs known`,
    theory: `${lessonsDone} of ${lessonsTotal} lessons · ${skillsStrong} of ${SKILL_IDS.length} skills strong`,
  };

  const testIn = record ? daysLeft(record, today()) : null;

  return (
    <section
      aria-labelledby="readiness-title"
      data-readiness={result.stage}
      style={stagger(1)}
      className={cn(READINESS_CARD, "dr-rise", className)}
    >
      <div className="flex items-center gap-4 sm:gap-5">
        <Ring percent={result.overall} ready={result.ready} />
        <div className="grid min-w-0 gap-1">
          <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
            {READINESS_EYEBROW}
          </p>
          <h2
            id="readiness-title"
            className="m-0 font-headline text-[clamp(26px,3.6vw,34px)] leading-[1.08] font-normal tracking-tight text-ink"
          >
            {STAGE_LABEL[result.stage]}
          </h2>
          <p className="m-0 text-[14.5px] leading-snug text-pretty text-ink-2">
            {verdict(result)}
          </p>
        </div>
      </div>

      {main ? (
        <Button
          asChild
          variant="rush"
          size="lg"
          className="w-full rounded-full sm:w-auto sm:justify-self-start"
        >
          <Link to={main.to} data-readiness-next={result.focus ?? "mock"}>
            <span className="min-w-0 truncate">
              {result.ready ? "Keep sharp" : "Next"}: {main.label}
            </span>
            <Icon
              icon={ArrowRightIcon}
              size={16}
              className="dr-arrow shrink-0"
            />
          </Link>
        </Button>
      ) : null}

      <ol className="m-0 grid list-none gap-2.5 p-0">
        {result.parts.map((part, i) => (
          <li key={part.id} className="dr-rise" style={stagger(i + 2)}>
            <PartRow
              index={i}
              id={part.id}
              percent={part.percent}
              ready={part.ready}
              detail={details[part.id]}
              focus={result.focus === part.id}
            />
          </li>
        ))}
      </ol>

      <div className="dr-rise flex flex-wrap gap-2" style={stagger(5)}>
        <Chip
          icon={TrophyIcon}
          tone={
            result.mock?.passed
              ? "good"
              : result.focus === "mock"
                ? "warn"
                : "plain"
          }
        >
          {result.mock
            ? `Mock test best: ${result.mock.clean} of ${result.mock.total} clean${result.mock.passed ? ", passed" : ""}`
            : "Mock test: not taken yet"}
        </Chip>
        {testIn !== null ? (
          <Chip
            icon={CalendarIcon}
            tone={testIn <= 7 && !result.ready ? "danger" : "plain"}
            data-test-day
          >
            {testIn === 0
              ? "Your NTSA test is today"
              : `NTSA test in ${testIn} ${testIn === 1 ? "day" : "days"}`}
          </Chip>
        ) : null}
      </div>

      <p
        data-totals
        aria-live="polite"
        className="m-0 border-t border-line pt-3 text-[13.5px] text-ink-3 tabular-nums"
      >
        {totals}
      </p>
    </section>
  );
}

const FOCUS_LINE: Record<PartId, string> = {
  board: "The board needs the most work.",
  signs: "The road signs need the most work.",
  theory: "Theory needs the most work.",
};

function verdict(r: TestReadiness): string {
  if (r.ready)
    return "Every part is ready and you've passed a mock test. Keep it fresh until your test day.";
  if (r.focus === "mock")
    return "Every part is ready. Pass a mock test, 4 of 5 tasks clean, to be sure.";
  if (r.stage === "none")
    return "Three parts to get ready: the board, the road signs and theory. Start with the board.";
  const left = r.parts.filter((p) => !p.ready).length;
  const focus = r.focus ? FOCUS_LINE[r.focus] : "";
  return `${left} of 3 parts still to get to 80%. ${focus}`.trim();
}

function Ring({ percent, ready }: { percent: number; ready: boolean }) {
  const green = ready || percent >= 80;
  return (
    <div
      role="img"
      aria-label={`${percent}% ready`}
      className="relative grid size-[92px] shrink-0 place-items-center sm:size-[108px]"
    >
      {ready ? (
        <span
          aria-hidden
          className="learn-ring-halo absolute inset-0 rounded-full border-[6px] border-kenya-green"
        />
      ) : null}
      <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90">
        <circle
          cx={50}
          cy={50}
          r={40}
          fill="none"
          strokeWidth={11}
          className="stroke-state-todo"
        />
        {percent > 0 ? (
          <circle
            cx={50}
            cy={50}
            r={40}
            fill="none"
            strokeWidth={11}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={100 - percent}
            className={cn(
              "learn-ring-arc",
              green ? "stroke-kenya-green" : "stroke-rush",
            )}
          />
        ) : null}
      </svg>
      <CountUp
        value={percent}
        suffix="%"
        className="absolute font-display text-[22px] font-bold text-ink sm:text-[25px]"
      />
    </div>
  );
}

function PartRow({
  index,
  id,
  percent,
  ready,
  detail,
  focus,
}: {
  index: number;
  id: PartId;
  percent: number;
  ready: boolean;
  detail: string;
  focus: boolean;
}) {
  const part = PART[id];
  return (
    <a
      href={part.anchor}
      data-part={id}
      data-ready={ready || undefined}
      style={stagger(index)}
      className={cn(
        "group grid raised grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border bg-surface px-3.5 py-3 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:ring-2 focus-visible:ring-rush",
        focus ? "learn-sheen border-rush" : "border-line",
      )}
    >
      <span
        className={cn(
          "grid size-10 place-items-center rounded-xl",
          ready
            ? "bg-state-done text-state-done-foreground"
            : "bg-paper-2 text-ink",
        )}
      >
        <Icon
          icon={ready ? CheckIcon : part.icon}
          size={20}
          className={ready ? "learn-tick" : undefined}
        />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-semibold">
            {part.name}
          </span>
          <span
            className={cn(
              "shrink-0 font-display text-[15px] font-bold tabular-nums",
              ready ? "text-success-strong" : "text-ink",
            )}
          >
            <CountUp
              value={percent}
              suffix="%"
              delay={300 + index * 110}
              duration={900}
            />
          </span>
        </span>
        <span className="text-[13px] leading-snug text-ink-3">{detail}</span>
      </span>
      <Icon
        icon={ChevronRightIcon}
        size={18}
        aria-hidden
        className="shrink-0 text-ink-3"
      />
      <Progress
        value={percent}
        tone={ready ? "green" : "rush"}
        aria-label={`${part.name}: ${percent}% ready`}
        className="learn-bar col-span-3 h-2"
      />
    </a>
  );
}

type ChipTone = "good" | "warn" | "danger" | "plain";

const CHIP: Record<ChipTone, string> = {
  good: "border-success-line bg-success-soft text-success-strong",
  warn: "border-warning-line bg-warning-soft text-warning-strong",
  danger: "border-danger-line bg-danger-soft text-danger-strong",
  plain: "border-line bg-paper-2 text-ink-2",
};

function Chip({
  icon,
  tone,
  children,
  ...rest
}: {
  icon: IconDef;
  tone: ChipTone;
  children: React.ReactNode;
} & React.ComponentProps<"p">) {
  return (
    <p
      {...rest}
      className={cn(
        "m-0 inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold",
        CHIP[tone],
      )}
    >
      <Icon icon={icon} size={15} className="shrink-0" />
      {children}
    </p>
  );
}
