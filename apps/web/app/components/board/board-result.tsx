/**
 * A drive scored like a theory lesson (owner, 2026-12-03: "we like how the
 * scoring feels with the stars etc on the theory classes"). The top of the
 * pass card is the lesson end card's: the stars landing, what the drive
 * taught, the best, and three numbers. A driving level already passed
 * opens on a cover like a finished lesson's: the best kept, how often
 * passed, from the first score to the best, and two ways in.
 */
import type { BoardChallenge } from "@workspace/board-core/challenges";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  GridIcon,
  PlayIcon,
  RefreshIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { useShallow } from "zustand/react/shallow";

import { InviteLine } from "~/components/account/invite-line";
import { BoardSheet } from "~/components/board/board-sheet";
import { RankMoveLine } from "~/components/leaderboard/rank-move-line";
import {
  BestNote,
  ResultStars,
  StarRow,
  Stat,
} from "~/components/progress/result-card";
import { COURSE_LEVELS, type Level } from "~/lib/board/curriculum";
import { drivePoint } from "~/lib/board/drive-point";
import { driveRecord, scorePercent } from "~/lib/board/score";
import { useBoardStore } from "~/lib/board-store";
import { liveStreak, readPracticeStreak } from "~/lib/practice-streak";

/** Seconds as the clock shows them: minutes, then seconds. */
function clockTime(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** The pass card's top: stars, what was learned, the best, the numbers. */
export function DriveResult({
  challenge,
  heading,
  eyebrow,
  stars,
  score,
  bestBefore,
  seconds,
  par,
}: {
  challenge: BoardChallenge;
  heading: string;
  eyebrow: string;
  stars: number;
  /** This drive's score, 0 to 1,000. */
  score: number;
  /** The best before it, 0 to 1,000; null at a first pass. */
  bestBefore: number | null;
  seconds: number;
  par: number;
}) {
  const percent = scorePercent(score);
  const point = React.useMemo(() => drivePoint(challenge), [challenge]);
  // Read as the card shows: the pass has counted today by now.
  const [days] = React.useState(
    () => liveStreak(readPracticeStreak()).days || 1,
  );
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <ResultStars
        stars={stars}
        fallbackSize="md"
        className="-mt-3 -mb-5 aspect-[360/220] w-full max-w-[15rem]"
      />
      <div className="flex flex-col gap-1">
        <p className="m-0 font-display text-[12px] font-bold tracking-wider text-ink-3 uppercase">
          {eyebrow}
        </p>
        <h2 className="m-0 font-headline text-[clamp(26px,7vw,30px)] leading-[1.08] font-normal tracking-tight text-balance">
          {heading}
        </h2>
      </div>
      {point ? (
        <p className="m-0 max-w-sm text-[14.5px] leading-snug text-ink-2">
          <span className="font-bold text-ink">You learned: </span>
          {point}
        </p>
      ) : null}
      <BestNote
        score={percent}
        bestBefore={bestBefore === null ? undefined : scorePercent(bestBefore)}
        className="text-[14px]"
      />
      {/* A better weekly place on the leaderboards (owner, 2026-12-03). */}
      <RankMoveLine />
      {/* Three stars: "Invite a friend" for a learner without a pass. */}
      <InviteLine stars={stars} />
      <dl data-msg="score" className="m-0 grid w-full grid-cols-3 gap-2">
        <Stat label="Score" value={`${percent}%`} />
        <Stat
          label="Time"
          value={clockTime(seconds)}
          note={`par ${clockTime(par)}`}
        />
        <Stat label="Days in a row" value={String(days)} className="dr-pop" />
      </dl>
      <p className="m-0 text-[12px] leading-snug text-ink-3">
        Start at 100%. Each mistake takes 15%, a hint 10%, and time over par up
        to 40%. 90% is three stars, 70% two.
      </p>
    </div>
  );
}

/**
 * A driving level passed before opens here, as a finished lesson opens on
 * its cover: the best kept, how often passed, and the way in to beat it.
 */
export function DriveCover({
  level,
  challenge,
  onRedo,
  onWatch,
  onLevels,
}: {
  level: Level;
  challenge: BoardChallenge;
  onRedo: () => void;
  /** Left out when there is no right way to play back. */
  onWatch?: () => void;
  onLevels: () => void;
}) {
  const record = useBoardStore(useShallow((s) => driveRecord(s, challenge.id)));
  const point = React.useMemo(() => drivePoint(challenge), [challenge]);
  const full = (record.best ?? 0) >= 100;
  return (
    <BoardSheet
      tone="pass"
      role="region"
      aria-labelledby="board-cover-title"
      strip={
        <>
          <span>
            Level {level.n} of {COURSE_LEVELS.length} · Done
          </span>
        </>
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <h2
          id="board-cover-title"
          className="m-0 font-headline text-[clamp(26px,7vw,30px)] leading-[1.08] font-normal tracking-tight text-balance"
        >
          {level.title}
        </h2>
        {point ? (
          <p className="m-0 max-w-sm text-[14px] leading-snug text-ink-2">
            <span className="font-bold text-ink">The point: </span>
            {point}
          </p>
        ) : null}
        <div
          role="img"
          aria-label={`Your best: ${record.stars} of 3 stars`}
          className="py-1"
        >
          <StarRow stars={record.stars} />
        </div>
        <dl
          className={
            record.first === null
              ? "m-0 grid w-full grid-cols-2 gap-2"
              : "m-0 grid w-full grid-cols-3 gap-2"
          }
        >
          <Stat
            label="Best"
            value={record.best === null ? "Done" : `${record.best}%`}
          />
          <Stat label="Times done" value={String(record.times)} />
          {record.first !== null ? (
            <Stat label="First" value={`${record.first}%`} />
          ) : null}
        </dl>
        <p className="m-0 text-[13.5px] leading-snug text-ink-2">
          {full
            ? "Full marks. Drive it again any time to keep it fresh."
            : record.first !== null &&
                record.best !== null &&
                record.best > record.first
              ? `From ${record.first}% the first time to ${record.best}% now. Can you reach 100?`
              : "Redo it any time to beat your score. Your best is always kept."}
        </p>
      </div>
      <Button
        type="button"
        variant="rush"
        size="lg"
        onClick={onRedo}
        data-feel="retry"
        data-primary
        data-nudge
        className="h-auto min-h-12 w-full flex-col gap-0.5 py-2.5"
      >
        <span className="flex items-center gap-2">
          <Icon icon={RefreshIcon} size={16} />
          {full ? "Drive it again" : "Redo for a better score"}
        </span>
        <span className="text-[12.5px] font-medium opacity-85">
          A fresh go. Your best stays.
        </span>
      </Button>
      {onWatch ? (
        <Button
          type="button"
          variant="ink"
          className="w-full"
          onClick={onWatch}
          data-feel="show"
        >
          <Icon icon={PlayIcon} size={14} />
          Watch it again
        </Button>
      ) : null}
      <Button
        type="button"
        variant="quiet"
        onClick={onLevels}
        className="w-full text-[13.5px]"
      >
        <Icon icon={GridIcon} size={16} />
        All levels
      </Button>
    </BoardSheet>
  );
}
