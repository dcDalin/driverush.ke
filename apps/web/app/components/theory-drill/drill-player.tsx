/**
 * The theory drill's player (`/theory/drill`), a presentational shell over
 * `theory-drill-store.ts`, which owns the steps, the timer and the voice.
 *
 * On the page: the ready card (how many questions are known, Start, the
 * think time, reading aloud, topics) or, once the day's free rounds are
 * played, the limit card. Start opens the run full screen, portalled to
 * `<body>` as the sign trainer's is (the root's page transition would trap
 * `position: fixed`): the question, read aloud; the countdown while the
 * learner answers in their head; the answer, read aloud; Knew it or
 * Missed it. A finished run ends on a result card.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  CloseIcon,
  PlayIcon,
  RefreshIcon,
  SoundIcon,
  TrophyIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Label } from "@workspace/ui/components/ui/label";
import { Progress } from "@workspace/ui/components/ui/progress";
import { Switch } from "@workspace/ui/components/ui/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import * as React from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/react/shallow";

import {
  RoundsLeftNote,
  SignsLimitCard,
} from "~/components/brand/signs-limit-card";
import {
  AnswerPoints,
  CountdownRing,
  CountUp,
  GradeFlash,
  RunDots,
  StreakChip,
  VoiceMeter,
} from "~/components/theory-drill/drill-motion";
import { DrillShowRow } from "~/components/theory-drill/drill-show";
import {
  DRILL_TOPICS,
  type DrillQuestion,
  type DrillTopicId,
} from "~/data/theory-drill";
import { ease, transition } from "~/lib/motion";
import { signCounts } from "~/lib/pelican-progress";
import { useActiveTime } from "~/lib/progress/events/active-time";
import type { SignRounds } from "~/lib/signs/use-sign-rounds";
import {
  drillClip,
  drillPool,
  THINK_SECONDS,
  useDrillStore,
} from "~/lib/theory-drill-store";
import { ROUND_SIZE, type RunScope, runTally } from "~/lib/trainer-rounds";

const TOPIC_TITLE = new Map(DRILL_TOPICS.map((t) => [t.id, t.title]));

export function DrillPlayer({ gate }: { gate: SignRounds }) {
  const s = useDrillStore(
    useShallow((st) => ({
      settings: st.settings,
      progress: st.progress,
      overlayOpen: st.overlayOpen,
    })),
  );
  const pool = React.useMemo(
    () => drillPool(s.settings.topics),
    [s.settings.topics],
  );
  const ids = React.useMemo(() => pool.map((q) => q.id), [pool]);
  const counts = signCounts(s.progress, ids);

  // Unmounting (leaving the page) pauses: nothing reads aloud on another page.
  React.useEffect(() => () => useDrillStore.getState().pause(), []);

  if (gate.limited && !s.overlayOpen) {
    return (
      <SignsLimitCard
        trainer="theory-drill"
        gate={gate}
        known={counts.known}
        total={pool.length}
      />
    );
  }

  return (
    <>
      <ReadyCard
        poolSize={pool.length}
        known={counts.known}
        onStart={(scope) => gate.begin(scope)}
      />
      <RoundsLeftNote gate={gate} />
      {s.overlayOpen ? <DrillOverlay gate={gate} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// the ready card
// ---------------------------------------------------------------------------
function ReadyCard({
  poolSize,
  known,
  onStart,
}: {
  poolSize: number;
  known: number;
  onStart: (scope?: RunScope) => void;
}) {
  const settings = useDrillStore((st) => st.settings);
  const setSetting = useDrillStore((st) => st.setSetting);
  const round = Math.min(ROUND_SIZE, poolSize);

  return (
    <section
      aria-label="Start the drill"
      className="grid gap-5 rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-7"
    >
      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-3 text-[14px]">
          <span className="font-semibold text-ink">
            You know {known} of {poolSize} questions
          </span>
          <span className="text-ink-3 tabular-nums">
            {poolSize ? Math.round((known / poolSize) * 100) : 0}%
          </span>
        </div>
        <Progress
          value={poolSize ? (known / poolSize) * 100 : 0}
          tone="green"
          showTicks={false}
          aria-label="Questions known"
        />
      </div>

      <div className="grid gap-2">
        <Button
          variant="ink"
          size="xl"
          className="w-full"
          disabled={poolSize === 0}
          onClick={() => onStart({ kind: "round" })}
        >
          <Icon icon={PlayIcon} size={18} />
          {poolSize === 0 ? "Pick a topic below" : `Start a round of ${round}`}
        </Button>
        {poolSize > round ? (
          <Button
            variant="paper"
            className="w-full"
            onClick={() => onStart({ kind: "chart" })}
          >
            All {poolSize} questions
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 border-t border-line pt-5">
        <div className="grid gap-2">
          <Label className="text-[13px] text-ink-2">Time to answer</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={String(settings.thinkSeconds)}
            onValueChange={(v) => {
              if (v) setSetting({ thinkSeconds: Number(v) });
            }}
            className="w-full"
          >
            {THINK_SECONDS.map((sec) => (
              <ToggleGroupItem
                key={sec}
                value={String(sec)}
                className="flex-1"
                aria-label={`${sec} seconds`}
              >
                {sec}s
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="drill-read-aloud" className="text-[14px] text-ink">
            Read aloud
          </Label>
          <Switch
            id="drill-read-aloud"
            checked={settings.playAudio}
            onCheckedChange={(on) => setSetting({ playAudio: on })}
          />
        </div>

        <div className="grid gap-2">
          <Label className="text-[13px] text-ink-2">
            Topics{" "}
            <span className="font-normal text-ink-3">
              {settings.topics.length === 0 ? "(all)" : ""}
            </span>
          </Label>
          <ToggleGroup
            type="multiple"
            variant="outline"
            size="sm"
            value={settings.topics}
            onValueChange={(v) => setSetting({ topics: v as DrillTopicId[] })}
            className="flex-wrap justify-start gap-2"
          >
            {DRILL_TOPICS.map((t) => (
              <ToggleGroupItem
                key={t.id}
                value={t.id}
                className="rounded-full px-3"
              >
                {t.title}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// the run, full screen
// ---------------------------------------------------------------------------
function DrillOverlay({ gate }: { gate: SignRounds }) {
  const s = useDrillStore(
    useShallow((st) => ({
      settings: st.settings,
      progress: st.progress,
      running: st.running,
      phase: st.phase,
      queue: st.queue,
      pos: st.pos,
      thinkStartedAt: st.thinkStartedAt,
      shown: st.shown,
      lastGrade: st.lastGrade,
      markShown: st.markShown,
      runRecalled: st.runRecalled,
      runMissed: st.runMissed,
      runMissCount: st.runMissCount,
      runStreak: st.runStreak,
      runBestStreak: st.runBestStreak,
      runScope: st.runScope,
      revealNow: st.revealNow,
      showAll: st.showAll,
      grade: st.grade,
      replay: st.replay,
      pause: st.pause,
      resume: st.resume,
      setSetting: st.setSetting,
      exit: st.exit,
    })),
  );
  const question = s.queue[s.pos];
  const tally = runTally(s.queue, s.runRecalled, s.runMissed);
  // The run's time counts as drill practice (owner, 2026-12-13), the
  // result card's does not.
  useActiveTime("drill", { enabled: s.phase !== "complete" });

  // Another run from the result card is a new round: past the day's free
  // rounds it closes the run, and the page shows the limit card.
  const again = (scope?: RunScope) => {
    if (!gate.begin(scope)) s.exit();
  };

  // No page scroll behind the run; Escape leaves it.
  React.useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      const st = useDrillStore.getState();
      if (e.key === "Escape") st.exit();
      else if (e.key === " " || e.key === "Enter") {
        if (st.phase === "asking" || st.phase === "thinking") {
          e.preventDefault();
          st.revealNow();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const paused = !s.running && s.phase !== "complete";

  const overlay = (
    <MotionConfig reducedMotion="user">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Theory drill"
        data-drill-phase={s.phase}
        className="fixed inset-0 z-40 flex flex-col bg-paper text-ink"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22, ease: ease.snap }}
      >
        <header className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2 px-4 pt-4 pb-2">
          <Button variant="paper" size="sm" onClick={() => s.exit()}>
            <Icon icon={CloseIcon} size={14} />
            Exit
          </Button>
          <span className="flex items-center gap-2">
            <span className="font-mono text-[12px] font-bold tracking-wider text-ink-2 tabular-nums">
              {s.phase === "complete"
                ? "Done"
                : `${tally.recalled} / ${tally.signsTotal}${s.runMissCount > 0 ? ` · ✗${s.runMissCount}` : ""}`}
            </span>
            {s.phase !== "complete" ? (
              <StreakChip streak={s.runStreak} />
            ) : null}
          </span>
          <Button
            variant="paper"
            size="sm"
            aria-pressed={s.settings.playAudio}
            aria-label={
              s.settings.playAudio ? "Stop reading aloud" : "Read aloud"
            }
            onClick={() => s.setSetting({ playAudio: !s.settings.playAudio })}
            className={cn(!s.settings.playAudio && "opacity-60")}
          >
            <Icon icon={SoundIcon} size={14} />
            {s.settings.playAudio ? "On" : "Off"}
          </Button>
        </header>

        {s.phase === "complete" ? (
          <ResultCard
            total={tally.signsTotal}
            firstTry={tally.firstTry}
            bestStreak={s.runBestStreak}
            ids={[...new Set(s.queue.map((q) => q.id))]}
            missed={s.runMissed}
            onDrill={() => again({ kind: "drill", ids: s.runMissed })}
            onNext={() => again({ kind: "round" })}
            onExit={() => s.exit()}
          />
        ) : question ? (
          <>
            <main className="flex flex-1 overflow-y-auto">
              {/* The graded card steps back while its mark is up. */}
              <div
                className={cn(
                  "m-auto grid w-full max-w-2xl gap-6 px-5 py-6 transition-opacity duration-200 sm:px-8",
                  s.phase === "graded" && s.markShown && "opacity-25",
                )}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${question.id}-${s.pos}`}
                    className="grid gap-3"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={transition.enter}
                  >
                    <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                      {TOPIC_TITLE.get(question.topic)}
                    </span>
                    {question.show?.length ? (
                      <DrillShowRow
                        items={question.show}
                        soundOn={s.settings.playAudio}
                        onPlaySound={() => s.replay("sound")}
                        className="py-1"
                      />
                    ) : null}
                    <h2 className="m-0 font-headline text-[clamp(26px,6.5vw,40px)] leading-[1.12] font-normal tracking-tight text-balance text-ink">
                      {question.q}
                    </h2>
                  </motion.div>
                </AnimatePresence>

                {s.phase === "asking" ? (
                  <VoiceMeter
                    label={s.settings.playAudio ? "Listen…" : "Read it…"}
                  />
                ) : s.phase === "thinking" ? (
                  <CountdownRing
                    key={`${question.id}-${s.thinkStartedAt}`}
                    seconds={s.settings.thinkSeconds}
                    startedAt={s.thinkStartedAt}
                    running={s.running}
                    points={question.answers.length}
                  />
                ) : (
                  <Answer
                    question={question}
                    shown={s.shown}
                    onShowAll={() => s.showAll()}
                  />
                )}
              </div>
            </main>

            <footer className="mx-auto grid w-full max-w-2xl gap-2 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {s.phase === "revealed" || s.phase === "graded" ? (
                <>
                  <div className="flex gap-2">
                    <Button
                      variant="green"
                      size="xl"
                      className="flex-1"
                      disabled={s.phase === "graded"}
                      onClick={() => s.grade("knew")}
                    >
                      <Icon icon={CheckIcon} size={18} />
                      Knew it
                    </Button>
                    <Button
                      variant="rush"
                      size="xl"
                      className="flex-1"
                      disabled={s.phase === "graded"}
                      onClick={() => s.grade("missed")}
                    >
                      <Icon icon={CloseIcon} size={18} />
                      Missed it
                    </Button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-ink-3">
                      Missed questions come back later this run.
                    </span>
                    {s.settings.playAudio && drillClip(question.id, "a") ? (
                      <Button
                        variant="quiet"
                        size="sm"
                        onClick={() => s.replay("a")}
                      >
                        <Icon icon={RefreshIcon} size={14} />
                        Hear it again
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <Button
                    variant="ink"
                    size="xl"
                    className="w-full"
                    onClick={() => s.revealNow()}
                  >
                    Show the answer
                  </Button>
                  {s.settings.playAudio && drillClip(question.id, "q") ? (
                    <Button
                      variant="quiet"
                      size="sm"
                      className="justify-self-center"
                      onClick={() => s.replay("q")}
                    >
                      <Icon icon={RefreshIcon} size={14} />
                      Hear the question again
                    </Button>
                  ) : null}
                </>
              )}
            </footer>
          </>
        ) : null}

        <AnimatePresence>
          {paused ? (
            <motion.div
              key="paused"
              className="absolute inset-0 z-30 flex items-center justify-center bg-ink/55"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <Button variant="paper" size="lg" onClick={() => s.resume()}>
                <Icon icon={PlayIcon} size={18} />
                Carry on
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>
        {s.phase !== "complete" ? (
          <GradeFlash
            grade={s.phase === "graded" && s.markShown ? s.lastGrade : null}
            streak={s.runStreak}
          />
        ) : null}
      </motion.div>
    </MotionConfig>
  );

  return typeof document !== "undefined"
    ? createPortal(overlay, document.body)
    : null;
}

/** The answer: its picture, if any, then its points as they are read. */
function Answer({
  question,
  shown,
  onShowAll,
}: {
  question: DrillQuestion;
  shown: number;
  onShowAll: () => void;
}) {
  return (
    <motion.div
      className="grid gap-3"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: ease.snap }}
    >
      {question.showAnswer?.length ? (
        <DrillShowRow
          items={question.showAnswer}
          soundOn={false}
          onPlaySound={() => {}}
        />
      ) : null}
      <AnswerPoints question={question} shown={shown} onShowAll={onShowAll} />
    </motion.div>
  );
}

function ResultCard({
  total,
  firstTry,
  bestStreak,
  ids,
  missed,
  onDrill,
  onNext,
  onExit,
}: {
  total: number;
  firstTry: number;
  bestStreak: number;
  ids: string[];
  missed: string[];
  onDrill: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  return (
    <main className="flex flex-1 overflow-y-auto">
      <motion.div
        className="m-auto grid w-full max-w-md justify-items-center gap-5 px-5 py-8 text-center"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={transition.enter}
      >
        <span className="grid size-16 place-items-center rounded-full bg-state-done text-state-done-foreground">
          <Icon icon={TrophyIcon} size={28} />
        </span>
        <h2 className="m-0 font-headline text-[clamp(30px,7vw,40px)] leading-[1.08] font-normal tracking-tight text-ink">
          Round <em className="text-rush italic">done</em>
        </h2>
        <p className="m-0 font-mono text-[56px] leading-none font-bold text-ink tabular-nums">
          <CountUp to={firstTry} />
          <span className="text-[24px] text-ink-3">/{total}</span>
        </p>
        <RunDots ids={ids} missed={missed} />
        <p className="m-0 text-[16px] leading-relaxed text-ink-2">
          You knew {firstTry} of {total} first time
          {bestStreak >= 3 ? `, ${bestStreak} in a row at best` : ""}.
          {missed.length > 0
            ? " The ones you missed come back sooner next time."
            : ""}
        </p>
        <div className="grid w-full gap-2">
          {missed.length > 0 ? (
            <Button
              variant="rush"
              size="xl"
              className="w-full"
              onClick={onDrill}
            >
              <Icon icon={RefreshIcon} size={18} />
              Go over the {missed.length} you missed
            </Button>
          ) : null}
          <Button
            variant={missed.length > 0 ? "paper" : "ink"}
            size="xl"
            className="w-full"
            onClick={onNext}
          >
            <Icon icon={PlayIcon} size={18} />
            Next round
          </Button>
          <Button variant="quiet" onClick={onExit}>
            Done for now
          </Button>
        </div>
      </motion.div>
    </main>
  );
}
