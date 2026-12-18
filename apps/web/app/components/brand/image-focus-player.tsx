import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  SettingsIcon,
  SoundIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import * as React from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/react/shallow";

import { ChartPreview } from "~/components/brand/chart-preview";
import { ImageFocusStage } from "~/components/brand/image-focus-stage";
import { MissTip } from "~/components/brand/miss-tip";
import { RevealCountdown } from "~/components/brand/reveal-countdown";
import {
  RoundsLeftNote,
  SignsLimitCard,
} from "~/components/brand/signs-limit-card";
import { TrainerReadyPanel } from "~/components/brand/trainer-ready-panel";
import { TrainerResultCard } from "~/components/brand/trainer-result-card";
import { getSignCategory } from "~/lib/image-focus";
import { missTip } from "~/lib/miss-tips";
import { ease, transition } from "~/lib/motion";
import { isMastered, signCounts } from "~/lib/pelican-progress";
import {
  getPracticeRegions,
  selectCanResume,
  usePelicanStore,
} from "~/lib/pelican-store";
import { useActiveTime } from "~/lib/progress/events/active-time";
import type { SignRounds } from "~/lib/signs/use-sign-rounds";
import { ROUND_SIZE, type RunScope, runTally } from "~/lib/trainer-rounds";

const STREAK_CALLOUTS = new Set([3, 5, 10]);

// --- motion -----------------------------------------------------------------
// The answer cascades in (headline → meta → note → actions) the moment the
// camera lands.
const ANSWER_CONTAINER = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } },
} satisfies Variants;
const ANSWER_HEADLINE = {
  hidden: { opacity: 0, y: 22, scale: 0.95 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.42, ease: ease.snap },
  },
} satisfies Variants;
const ANSWER_ITEM = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.34, ease: ease.snap } },
} satisfies Variants;

/**
 * The Pelican road-sign recall trainer — a presentational shell over the Zustand
 * store (`pelican-store.ts`), which owns the state machine, timers and audio.
 * The "ready" card is in-page; pressing Start opens an immersive fullscreen
 * overlay (portalled to `<body>`) that pans + zooms over the chart, dims/blurs
 * the rest, and reveals the name in a bottom sheet (with optional self-grading).
 */
export function ImageFocusPlayer({
  className,
  link,
  onStart,
  gate,
}: {
  className?: string;
  /** A deep link to honour, if the learner arrived on one. */
  link: RunScope | null;
  onStart: (scope?: RunScope) => void;
  /**
   * The day's free rounds (`~/lib/signs/use-sign-rounds`): a new run goes
   * through `begin`, and at the limit the ready card is the limit card.
   */
  gate?: SignRounds;
}) {
  useActiveTime("pelican");
  const s = usePelicanStore(
    useShallow((st) => ({
      board: st.board,
      settings: st.settings,
      progress: st.progress,
      overlayOpen: st.overlayOpen,
      running: st.running,
      settingsOpen: st.settingsOpen,
      phase: st.phase,
      queue: st.queue,
      pos: st.pos,
      runRecalled: st.runRecalled,
      runMissed: st.runMissed,
      runMissCount: st.runMissCount,
      runStreak: st.runStreak,
      runBestStreak: st.runBestStreak,
      runScope: st.runScope,
      canResume: selectCanResume(st),
      // Pull the run by reference — it's stable across renders (only
      // mutated when we explicitly set it) — and derive display stats
      // inline in JSX. Returning a fresh `{ signsDone, total, ... }` from
      // the selector here breaks useShallow's equality check and infinite
      // re-renders the player.
      inProgressRun: st.inProgressRun,
      // actions (stable references)
      start: st.start,
      resumeRun: st.resumeRun,
      pause: st.pause,
      resume: st.resume,
      next: st.next,
      prev: st.prev,
      revealNow: st.revealNow,
      gradeAndNext: st.gradeAndNext,
      continueAfterMiss: st.continueAfterMiss,
      replayRegionAudio: st.replayRegionAudio,
      setSettingsOpen: st.setSettingsOpen,
      exit: st.exit,
    })),
  );
  const region = s.queue[s.pos];
  // Another run from the result card is a new round: past the day's free
  // rounds it closes the overlay, and the ready card says why.
  const again = (scope?: RunScope) => {
    if (!gate) return s.start(scope);
    if (!gate.begin(scope)) s.exit();
  };
  const focusedView =
    s.phase === "focused" || s.phase === "revealed" || s.phase === "missed";

  // Lock body scroll while the fullscreen overlay is open.
  React.useEffect(() => {
    if (!s.overlayOpen || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [s.overlayOpen]);

  // Escape exits the fullscreen overlay.
  React.useEffect(() => {
    if (!s.overlayOpen || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") usePelicanStore.getState().exit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.overlayOpen]);

  // Tear down timers/audio if the player unmounts (e.g. navigating away or
  // refreshing). DELIBERATELY pause() here, not exit() — we want the saved
  // run (inProgressRun in localStorage) to survive navigation so the user
  // returns to a Resume CTA. exit() wipes that save and is reserved for
  // explicit user-initiated exit buttons.
  React.useEffect(() => () => usePelicanStore.getState().pause(), []);

  const practiced = React.useMemo(
    () =>
      getPracticeRegions(s.board, {
        categories: s.settings.categories,
        chart: s.settings.chart,
      }),
    [s.board, s.settings.categories, s.settings.chart],
  );
  const total = practiced.length;
  // A linked round (`?cat=`, `?chart=`): the card says what it plays and
  // frames its chart, since links never touch the saved settings.
  const linkedRound = link?.kind === "round" ? link : null;
  const linkedChart = s.board?.charts?.find(
    (c) => c.id === (linkedRound?.chart ?? s.settings.chart),
  );
  const linkedLabel = React.useMemo(() => {
    if (!linkedRound) return undefined;
    const size = getPracticeRegions(s.board, {
      categories: linkedRound.categories ?? s.settings.categories,
      chart: linkedRound.chart ?? s.settings.chart,
    }).length;
    const category =
      linkedRound.categories?.length === 1
        ? getSignCategory(linkedRound.categories[0]!).label.toLowerCase()
        : undefined;
    const chartAt = s.board?.charts?.findIndex(
      (c) => c.id === linkedRound.chart,
    );
    return `Start ${Math.min(ROUND_SIZE, size)} ${category ?? "signs"}${
      chartAt != null && chartAt >= 0 ? ` from chart ${chartAt + 1}` : ""
    }`;
  }, [linkedRound, s.board, s.settings.categories, s.settings.chart]);
  const poolIds = React.useMemo(() => practiced.map((r) => r.id), [practiced]);
  const counts = signCounts(s.progress, poolIds);

  if (!s.board || total === 0) {
    return (
      <div
        className={cn(
          "flex aspect-video w-full items-center justify-center rounded-lg border border-line bg-paper-3 text-center font-sans text-[11px] font-medium tracking-wider text-ink-3 uppercase",
          className,
        )}
      >
        No signs to practise
      </div>
    );
  }

  const { settings, phase, pos, running } = s;
  const cat = region ? getSignCategory(region.category) : null;
  const revealDelay = region?.revealDelay ?? settings.revealDelay;
  const effectiveRunning =
    s.overlayOpen && running && !s.settingsOpen && phase !== "complete";
  const showCountdown =
    effectiveRunning && phase === "focused" && settings.revealMode === "auto";
  const paused = s.overlayOpen && !running && phase !== "complete";
  const tally = runTally(s.queue, s.runRecalled, s.runMissed);
  const savedRun =
    s.canResume && s.inProgressRun
      ? {
          nextSign: Math.min(
            s.inProgressRun.pos + 2,
            s.inProgressRun.queueIds.length,
          ),
          total: s.inProgressRun.queueIds.length,
        }
      : null;

  // ---------- ready card (not playing) ----------
  if (!s.overlayOpen) {
    return (
      <div className={className}>
        <ChartPreview
          imageSrc={s.board.imageSrc}
          imageWidth={s.board.imageWidth}
          imageHeight={s.board.imageHeight}
          chart={linkedChart}
          className="rounded-lg border border-line"
        />
        {gate?.limited ? (
          <SignsLimitCard
            trainer="pelican"
            gate={gate}
            known={counts.known}
            total={total}
            savedRun={savedRun}
            onResume={() => s.resumeRun()}
          />
        ) : (
          <>
            <TrainerReadyPanel
              link={link}
              startLabel={linkedLabel}
              poolSize={total}
              chartSize={total}
              selfGrading={settings.selfGrading}
              counts={counts}
              savedRun={savedRun}
              onStart={onStart}
              onResume={() => s.resumeRun()}
              onSettings={() => s.setSettingsOpen(true)}
            />
            {gate ? <RoundsLeftNote gate={gate} /> : null}
          </>
        )}
      </div>
    );
  }

  // ---------- fullscreen overlay (playing) — portalled to <body> ----------
  const overlay = (
    <motion.div
      className="fixed inset-0 z-40 overflow-hidden bg-ink"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: ease.snap }}
    >
      {/* Stage — fills the whole viewport; everything else floats on top */}
      <ImageFocusStage
        imageSrc={s.board.imageSrc}
        region={region ?? null}
        focused={focusedView}
        blurIntensity={settings.blurIntensity}
        dimIntensity={settings.dimIntensity}
        animationDuration={s.board.settings.animationDuration}
        fill
        className="absolute inset-0"
      />

      {/* tap-to-reveal target (manual mode) — below the chrome, above the stage */}
      {phase === "focused" && settings.revealMode === "manual" && (
        <button
          type="button"
          aria-label="Reveal answer"
          onClick={() => s.revealNow()}
          className="absolute inset-0 z-0 cursor-pointer"
        />
      )}

      {/* reveal countdown — slim "Tach" bar pinned above the navbar */}
      {showCountdown && (
        <RevealCountdown key={region?.id ?? "t"} seconds={revealDelay} />
      )}

      {/* top bar — slim & steady (tabular counter, no jitter); the extra top
          padding always reserves room for the reveal bar above it */}
      <motion.div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-1.5 px-3 pt-4 pb-2"
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ ...transition.enter, delay: 0.1 }}
      >
        <Button
          variant="paper"
          size="sm"
          onClick={() => s.exit()}
          aria-label="Exit trainer"
          className="pointer-events-auto"
        >
          <Icon icon={CloseIcon} size={14} />
          Exit
        </Button>
        <span className="bg-ink/70 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider whitespace-nowrap text-paper tabular-nums">
          {settings.selfGrading
            ? `${tally.recalled} / ${tally.signsTotal}${s.runMissCount > 0 ? ` · ✗${s.runMissCount}` : ""}${s.runStreak >= 2 ? ` · ${s.runStreak} in a row` : ""}`
            : `${pos + 1} / ${s.queue.length}`}
        </span>
        <Button
          variant="paper"
          size="sm"
          onClick={() => s.setSettingsOpen(true)}
          aria-label="Settings"
          className="pointer-events-auto"
        >
          <Icon icon={SettingsIcon} size={14} />
        </Button>
      </motion.div>

      {/* streak callout at 3, 5 and 10 in a row; fades itself away */}
      {settings.selfGrading && STREAK_CALLOUTS.has(s.runStreak) && (
        <div
          key={`streak-${s.runStreak}`}
          aria-live="polite"
          className="dr-flash pointer-events-none absolute inset-x-0 top-16 z-20 flex justify-center"
        >
          <span className="rounded-lg border border-line bg-kenya-green px-3 py-1 font-display text-[15px] font-bold tracking-tight text-kenya-green-foreground shadow-stamp-xs">
            {s.runStreak} in a row
          </span>
        </div>
      )}

      {/* manual reveal button */}
      {phase === "focused" && settings.revealMode === "manual" && (
        <motion.div
          className="absolute inset-x-0 bottom-24 z-20 flex justify-center"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition.enter}
        >
          <Button variant="rush" size="lg" onClick={() => s.revealNow()}>
            Reveal answer
          </Button>
        </motion.div>
      )}

      {/* bottom controls — slide up while you can navigate, away on reveal */}
      <AnimatePresence>
        {(phase === "initial" || phase === "focused") && (
          <motion.div
            key="controls"
            className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-2 bg-ink/80 px-3 py-3 backdrop-blur-sm"
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={transition.page}
          >
            <Button
              variant="paper"
              size="sm"
              onClick={() => s.prev()}
              disabled={pos === 0}
              aria-label="Previous sign"
            >
              <Icon icon={ChevronLeftIcon} size={14} />
            </Button>
            <Button
              variant="paper"
              size="sm"
              onClick={() => (running ? s.pause() : s.resume())}
            >
              <Icon icon={running ? PauseIcon : PlayIcon} size={14} />
              {running ? "Pause" : "Resume"}
            </Button>
            <Button
              variant="paper"
              size="sm"
              onClick={() => s.start(s.runScope)}
              aria-label="Restart"
            >
              <Icon icon={RefreshIcon} size={14} />
            </Button>
            <Button
              variant="paper"
              size="sm"
              onClick={() => s.next()}
              aria-label="Skip / next sign"
            >
              Skip
              <Icon icon={ChevronRightIcon} size={14} />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* paused scrim */}
      <AnimatePresence>
        {paused && (
          <motion.div
            key="paused"
            className="absolute inset-0 z-30 flex items-center justify-center bg-ink/55"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <motion.div
              initial={{ scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...transition.enter, delay: 0.04 }}
            >
              <Button variant="paper" size="lg" onClick={() => s.resume()}>
                <Icon icon={PlayIcon} size={18} />
                Resume
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* run complete — a confetti result card for a self-graded run (you can't
          finish one without recalling every sign, since misses re-queue), or a
          plain "deck done" card for a hands-free flip-through */}
      <AnimatePresence>
        {phase === "complete" && (
          <TrainerResultCard
            trainer="pelican"
            selfGraded={settings.selfGrading}
            scope={s.runScope.kind}
            signsTotal={tally.signsTotal}
            recalled={tally.recalled}
            firstTry={tally.firstTry}
            missed={practiced.filter((r) => s.runMissed.includes(r.id))}
            poolTotal={total}
            counts={counts}
            bestStreak={s.runBestStreak}
            share={{
              surface: "pelican_complete",
              payload: {
                kind: "pelican",
                total: tally.signsTotal,
                firstTry: tally.firstTry,
              },
            }}
            onDrill={() => again({ kind: "drill", ids: s.runMissed })}
            onNext={() =>
              again(s.runScope.kind === "chart" ? { kind: "chart" } : undefined)
            }
            onResetMastery={() => usePelicanStore.getState().resetProgress()}
            onExit={() => s.exit()}
          />
        )}
      </AnimatePresence>

      {/* answer bottom sheet */}
      <Sheet open={phase === "revealed" || phase === "missed"} modal={false}>
        <SheetContent
          side="bottom"
          hideOverlay
          showCloseButton={false}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="max-h-[80vh] gap-0 overflow-y-auto p-0"
        >
          {region && (
            <motion.div
              key={region.id}
              variants={ANSWER_CONTAINER}
              initial="hidden"
              animate="show"
              className="mx-auto w-full max-w-2xl space-y-3 p-4 sm:p-5"
            >
              <motion.div variants={ANSWER_HEADLINE}>
                <SheetTitle className="m-0 font-display text-[clamp(22px,4.5vw,32px)] leading-[0.95] font-semibold tracking-tight text-ink">
                  {region.name || "(unnamed sign)"}
                </SheetTitle>
              </motion.div>
              <motion.div
                variants={ANSWER_ITEM}
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-sans text-[10px] font-medium tracking-wider text-ink-3 uppercase"
              >
                <span className="text-ink-2">{cat?.label}</span>
                {region.code && <span>· {region.code}</span>}
              </motion.div>
              <motion.div variants={ANSWER_ITEM}>
                {region.note ? (
                  <SheetDescription className="m-0 text-[13.5px] leading-snug text-ink-2">
                    {region.note}
                  </SheetDescription>
                ) : (
                  <SheetDescription className="sr-only">
                    Road sign answer
                  </SheetDescription>
                )}
              </motion.div>
              {settings.playAudio && region.audioSrc && (
                <motion.div variants={ANSWER_ITEM}>
                  <Button
                    variant="paper"
                    size="sm"
                    onClick={() => s.replayRegionAudio()}
                  >
                    <Icon icon={SoundIcon} size={14} />
                    Replay sound
                  </Button>
                </motion.div>
              )}

              {phase === "missed" ? (
                <motion.div variants={ANSWER_ITEM} className="space-y-3">
                  <MissTip tip={missTip(region)} />
                  <Button
                    variant="ink"
                    className="w-full"
                    onClick={() => s.continueAfterMiss()}
                  >
                    Next sign
                    <Icon icon={ChevronRightIcon} size={14} />
                  </Button>
                  <p className="font-sans text-[10px] font-medium tracking-wider text-ink-3 uppercase">
                    It comes back later this run.
                  </p>
                </motion.div>
              ) : settings.selfGrading ? (
                <motion.div variants={ANSWER_ITEM} className="space-y-3">
                  <div className="flex gap-2 pt-1">
                    <Button
                      variant="green"
                      className="flex-1"
                      onClick={() => s.gradeAndNext("knew")}
                    >
                      <Icon icon={CheckIcon} size={14} />
                      Knew it
                    </Button>
                    <Button
                      variant="rush"
                      className="flex-1"
                      onClick={() => s.gradeAndNext("missed")}
                    >
                      <Icon icon={CloseIcon} size={14} />
                      Missed it
                    </Button>
                  </div>
                  <p className="font-sans text-[10px] font-medium tracking-wider text-ink-3 uppercase">
                    Missed signs come back later this run.
                    {isMastered(s.progress, region.id) ? " · known ✓" : ""}
                  </p>
                </motion.div>
              ) : (
                <motion.div variants={ANSWER_ITEM} className="flex gap-2 pt-1">
                  <Button variant="paper" onClick={() => s.prev()}>
                    <Icon icon={ChevronLeftIcon} size={14} />
                    Prev
                  </Button>
                  <Button
                    variant="ink"
                    className="flex-1"
                    onClick={() => s.next()}
                  >
                    Next
                    <Icon icon={ChevronRightIcon} size={14} />
                  </Button>
                </motion.div>
              )}
            </motion.div>
          )}
        </SheetContent>
      </Sheet>
    </motion.div>
  );

  return typeof document !== "undefined"
    ? createPortal(overlay, document.body)
    : null;
}
