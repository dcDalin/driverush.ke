/**
 * A Review or a Mistakes session (`app/lib/lesson/review.ts`): questions
 * from several lessons, one at a time, on the lesson player's engine and
 * frame (`block-runner.tsx`). Each lesson the session draws on renders its
 * body once, inside `LessonScopeContext`, and only the chosen blocks show,
 * each in its place in the session (CSS `order`).
 *
 * An answer counts as practice of that question: its skills' boxes move,
 * a mistake is noted or put right, its event is sent. It never touches a
 * lesson's attempt in progress. Nothing is resumed: a session is three
 * minutes, and the next one is picked fresh.
 */
import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  RefreshIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { ShareButton } from "~/components/brand/share-button";
import {
  chapterById,
  MISTAKES_PATH,
  questionFile,
  roadTestId,
  THEORY_COURSE,
  THEORY_PATH,
  type TheoryChapter,
} from "~/content/theory/course";
import { skillById } from "~/content/theory/skills";
import { analytics } from "~/lib/analytics";
import type { BlockInfo } from "~/lib/lesson/block-types";
import { courseStops, nextStop } from "~/lib/lesson/course-progress";
import { chapterReturn } from "~/lib/lesson/course-tree";
import { loadLesson } from "~/lib/lesson/lesson-modules";
import type { LessonModule } from "~/lib/lesson/lesson-types";
import {
  isBlockDue,
  isSceneItem,
  pickMistakes,
  pickReview,
  pickRoadTest,
  type ReviewBlock,
  reviewKey,
  roadTestNeeds,
} from "~/lib/lesson/review";
import { REVIEW_BLOCKS } from "~/lib/lesson/review-blocks.gen";
import { chapterDrill } from "~/lib/lesson/theory-drills";
import { blockAnswered, roadTestPassed } from "~/lib/lesson/theory-events";
import {
  type BlockResult,
  gradeOf,
  type SavedLesson,
  useTheoryStore,
} from "~/lib/lesson/theory-store";
import { bumpPracticeStreak } from "~/lib/practice-streak";
import { useActiveTime } from "~/lib/progress/events/active-time";
import { BUZZ, buzz, playSfx } from "~/lib/sounds";

import { PlayerFrame, useBlockRunner } from "./block-runner";
import { ChapterPlate } from "./chapter-plate";
import { DrillSlot } from "./drill-slot";
import { preloadLesson } from "./lazy-blocks";
import { LESSON_COMPONENTS } from "./lesson-components";
import { LessonScopeContext } from "./lesson-runtime";
import { LottieMoment } from "./lottie-moment";
import { said } from "./why";

export type SessionKind = "review" | "mistakes" | "road_test";

const COPY = {
  review: {
    eyebrow: "Review",
    title: "Keep it fresh",
    close: "Close the review",
    done: "Review done",
    empty:
      "A review asks questions you have already met. Finish a lesson or two first.",
  },
  road_test: {
    eyebrow: "Road test",
    title: "",
    close: "Close the road test",
    done: "Road test",
    empty: "This chapter has no questions for a road test yet.",
  },
  mistakes: {
    eyebrow: "Mistakes",
    title: "Put them right",
    close: "Close mistakes",
    done: "Mistakes done",
    empty:
      "Nothing to put right. A question you get wrong comes here until you get it right on two different days.",
  },
} as const;

/** What a review asks: the questions due again, then the weakest others. */
function reviewNote(
  items: readonly ReviewBlock[],
  skills: Parameters<typeof isBlockDue>[1],
) {
  const due = items.filter((b) => isBlockDue(b, skills, Date.now())).length;
  const rest = items.length - due;
  if (due === 0) {
    return `${items.length} questions on your weakest skills, from lessons you have done.`;
  }
  return rest > 0
    ? `${due} due again, and ${rest} more on your weakest skills.`
    : `${due} ${due === 1 ? "question" : "questions"} due again.`;
}

export function SessionPlayer({
  kind,
  chapterId,
}: {
  kind: SessionKind;
  /** A road test's chapter. */
  chapterId?: string;
}) {
  // Picked from this phone's progress: render after mount.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const [round, setRound] = React.useState(0);
  if (!mounted) return <LoadingPanel label="Picking your questions" />;
  return (
    <Session
      key={round}
      kind={kind}
      chapterId={chapterId}
      onAgain={() => setRound((r) => r + 1)}
    />
  );
}

function Session({
  kind,
  chapterId,
  onAgain,
}: {
  kind: SessionKind;
  chapterId?: string;
  onAgain: () => void;
}) {
  const store = useTheoryStore.getState;
  const chapter = chapterById(chapterId);
  const [items] = React.useState<ReviewBlock[]>(() =>
    kind === "road_test"
      ? pickRoadTest(
          REVIEW_BLOCKS,
          chapter?.lessons.map((l) => l.id) ?? [],
          Date.now(),
          undefined,
          chapter?.id,
        )
      : kind === "review"
        ? pickReview(REVIEW_BLOCKS, store(), Date.now())
        : pickMistakes(REVIEW_BLOCKS, store()),
  );
  const [modules, setModules] = React.useState<Map<
    string,
    LessonModule
  > | null>(null);

  React.useEffect(() => {
    const ids = [...new Set(items.map((b) => b.lesson))];
    let live = true;
    void Promise.all(
      ids.flatMap((id) => {
        // A lesson's file, or a road test's own questions.
        const file = questionFile(id);
        return file
          ? [
              loadLesson(file).then(async (m) => {
                // Its scenes too, so none pops in mid-session.
                await preloadLesson(m).catch(() => {});
                return [id, m] as const;
              }),
            ]
          : [];
      }),
    ).then((loaded) => {
      if (live) setModules(new Map(loaded));
    });
    return () => {
      live = false;
    };
  }, [items]);

  if (items.length === 0) return <EmptySession kind={kind} />;
  if (!modules) return <LoadingPanel label="Picking your questions" />;
  // A lesson that did not load (offline, its chunk missing) is left out.
  const playable = items.filter((b) => modules.has(b.lesson));
  if (playable.length === 0) return <EmptySession kind={kind} />;
  return (
    <SessionRun
      kind={kind}
      chapter={chapter}
      items={playable}
      modules={modules}
      onAgain={onAgain}
    />
  );
}

type Summary = {
  right: number;
  total: number;
  /** Every topic the session practised, and how its review box moved. */
  practised: { title: string; change: "up" | "held" | "down" }[];
  streak: number | null;
  /** A road test's outcome. */
  passed?: boolean;
  firstPass?: boolean;
  /** A road test's misses, in order, with what was wrong (held to the end). */
  misses?: { topic: string; reason: string | null }[];
};

function SessionRun({
  kind,
  chapter,
  items,
  modules,
  onAgain,
}: {
  kind: SessionKind;
  chapter: TheoryChapter | null;
  items: ReviewBlock[];
  modules: Map<string, LessonModule>;
  onAgain: () => void;
}) {
  const store = useTheoryStore.getState;
  const sound = useTheoryStore((s) => s.sound);
  const copy = COPY[kind];
  const [summary, setSummary] = React.useState<Summary | null>(null);
  const [saved, setSaved] = React.useState<SavedLesson>(() => ({
    blocks: {},
    startedAt: Date.now(),
  }));
  const before = React.useRef(store().skills);
  const right = React.useRef(0);
  const missed = React.useRef<NonNullable<Summary["misses"]>>([]);
  // A road test opens on its rules, as a test does: Start begins it.
  const [started, setStarted] = React.useState(kind !== "road_test");
  useActiveTime("theory", { enabled: !summary });

  const blocks = React.useMemo<BlockInfo[]>(
    () =>
      items.map((b) => ({
        id: reviewKey(b),
        type: b.type as BlockInfo["type"],
        scored: true,
        weight: b.weight,
        hash: b.hash,
        skills: b.skills,
      })),
    [items],
  );
  const byKey = React.useMemo(
    () => new Map(items.map((b) => [reviewKey(b), b])),
    [items],
  );

  const runner = useBlockRunner({
    blocks,
    initialCursor: 0,
    saved,
    preview: false,
    test: kind === "road_test",
    sound,
    answeredBefore: (id) => id in saved.blocks,
    onAnswer: (id, info, result: BlockResult, state, seconds, feedback) => {
      const item = byKey.get(id);
      if (!item) return;
      const block = { id: item.block, hash: info.hash, skills: info.skills };
      store().saveReview(item.lesson, block, result);
      blockAnswered(item.lesson, block, result, seconds, store().skills);
      if (gradeOf(result) === "knew") right.current += 1;
      else if (kind === "road_test") {
        missed.current.push({
          topic: info.skills.map((s) => skillById(s)?.title ?? s)[0] ?? "",
          reason:
            typeof feedback?.message === "string" ? feedback.message : null,
        });
      }
      setSaved((s) => ({
        ...s,
        blocks: { ...s.blocks, [id]: { ...result, hash: info.hash, state } },
      }));
    },
    onFinish: () => {
      if (sound) playSfx("complete");
      buzz(BUZZ.done);
      const after = store().skills;
      // Every topic practised, not only those whose box moved up: one
      // already at the top, or practised again today, still counts.
      const practised = [...new Set(items.flatMap((b) => b.skills))].map(
        (id) => {
          const now = after[id]?.box ?? 0;
          const was = before.current[id]?.box ?? 0;
          return {
            title: skillById(id)?.title ?? id,
            change:
              now > was
                ? ("up" as const)
                : now < was
                  ? ("down" as const)
                  : ("held" as const),
          };
        },
      );
      let road: Pick<Summary, "passed" | "firstPass"> = {};
      if (kind === "road_test" && chapter) {
        const passed = right.current >= roadTestNeeds(items.length);
        const before = store().roadTests[chapter.id]?.passedAt;
        store().finishRoadTest(chapter.id, right.current, items.length, passed);
        if (passed) {
          roadTestPassed(roadTestId(chapter), right.current, items.length);
        }
        road = { passed, firstPass: passed && !before };
        analytics.theoryRoadTestFinished({
          chapter: chapter.id,
          passed,
          first_pass: passed && !before,
          right: right.current,
          total: items.length,
        });
      }
      setSummary({
        right: right.current,
        total: items.length,
        practised,
        streak: bumpPracticeStreak()?.days ?? null,
        ...road,
        misses: kind === "road_test" ? missed.current : undefined,
      });
      window.scrollTo({ top: 0 });
    },
  });

  if (summary) {
    return kind === "road_test" && chapter ? (
      <RoadTestDone chapter={chapter} summary={summary} onAgain={onAgain} />
    ) : (
      <SessionDone kind={kind} summary={summary} onAgain={onAgain} />
    );
  }

  if (!started && chapter) {
    return (
      <RoadTestStart
        chapter={chapter}
        total={items.length}
        scenes={items.filter(isSceneItem).length}
        onStart={() => setStarted(true)}
      />
    );
  }

  return (
    <PlayerFrame
      runner={runner}
      blocks={blocks}
      eyebrow={
        kind === "road_test" && chapter
          ? `Chapter ${chapter.n}: road test`
          : copy.eyebrow
      }
      title={kind === "road_test" && chapter ? chapter.title : copy.title}
      note={
        <p className="m-0 mt-2 text-[15px] text-ink-2">
          {kind === "road_test"
            ? `${items.length} questions from this chapter. ${roadTestNeeds(items.length)} right first time passes.`
            : kind === "review"
              ? reviewNote(items, store().skills)
              : `${items.length} ${items.length === 1 ? "question" : "questions"} you got wrong. Right first time on two different days puts each one right.`}
        </p>
      }
      exitTo={
        kind === "road_test" && chapter
          ? chapterReturn(THEORY_PATH, chapter.id)
          : THEORY_PATH
      }
      closeLabel={copy.close}
      sound={sound}
      onSound={() => store().setSound(!sound)}
    >
      {[...modules].map(([lessonId, module]) => (
        <LessonScopeContext key={lessonId} value={lessonId}>
          <module.default
            components={
              LESSON_COMPONENTS as Record<string, React.ComponentType<never>>
            }
          />
        </LessonScopeContext>
      ))}
    </PlayerFrame>
  );
}

function SessionDone({
  kind,
  summary,
  onAgain,
}: {
  kind: SessionKind;
  summary: Summary;
  onAgain: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-paper px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          {COPY[kind].done}
        </p>
        <h1 className="m-0 font-display text-[32px] leading-tight font-semibold text-ink">
          {summary.right} of {summary.total} right first time
        </h1>
        {summary.practised.length > 0 ? (
          <div className="w-full rounded-soft border border-line bg-surface p-4 text-left">
            <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
              {summary.practised.every((t) => t.change === "up")
                ? "Getting stronger"
                : "What you practised"}
            </p>
            <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0 text-[15.5px] text-ink">
              {summary.practised.map((topic) => (
                <li key={topic.title} className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-1 grid size-4 shrink-0 place-items-center rounded-full",
                      topic.change === "up" &&
                        "bg-success text-success-foreground",
                      topic.change === "held" && "bg-neutral-strong",
                      topic.change === "down" &&
                        "bg-state-next text-state-next-foreground",
                    )}
                  >
                    {topic.change === "up" ? (
                      <Icon icon={CheckIcon} size={11} />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    {topic.title}
                    <span className="ml-1.5 text-[13.5px] text-ink-2">
                      {topic.change === "up"
                        ? "stronger"
                        : topic.change === "held"
                          ? "kept"
                          : "worth another look"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {summary.streak ? (
          <p className="m-0 text-[15px] text-ink-2">
            {summary.streak} {summary.streak === 1 ? "day" : "days"} in a row.
          </p>
        ) : null}
        <div className="flex w-full flex-col gap-3">
          <Button type="button" size="lg" variant="ink" onClick={onAgain}>
            <Icon icon={RefreshIcon} size={18} />
            {kind === "review" ? "Another review" : "Check again"}
          </Button>
          <Button asChild size="lg" variant="paper">
            <Link to={THEORY_PATH}>Back to the course</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function RoadTestDone({
  chapter,
  summary,
  onAgain,
}: {
  chapter: TheoryChapter;
  summary: Summary;
  onAgain: () => void;
}) {
  const needs = roadTestNeeds(summary.total);
  const misses = summary.total - summary.right;
  // Read when the card shows: the test is saved by now.
  const [upNext] = React.useState(() => {
    const s = useTheoryStore.getState();
    const stop = nextStop(
      courseStops(THEORY_COURSE.chapters, {
        lessons: s.lessons,
        play: s.play,
        roadTests: s.roadTests,
      }),
    );
    if (!stop) return null;
    return {
      href: stop.href,
      title:
        stop.kind === "lesson"
          ? stop.lesson.title
          : `Road test, ${stop.chapter.title}`,
      sameChapter: stop.chapter.id === chapter.id,
    };
  });
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-paper px-4 py-10">
      {/* The big moment gets the confetti (the chapter's own). */}
      {summary.passed ? (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
          <LottieMoment
            name="chapter"
            className="aspect-square w-[min(100vw,30rem)]"
          />
        </div>
      ) : null}
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          Chapter {chapter.n}: road test
        </p>
        {summary.passed ? (
          <>
            {/* A pass is a medal: it lands, its tick draws, and sparks
                leave its edge (`scripts/build-celebrations.mjs`). */}
            <LottieMoment
              name="medal"
              className="-my-8 aspect-square w-full max-w-[15rem]"
            />
            <ChapterPlate n={chapter.n} size="lg" className="dr-pop" />
            <h1 className="m-0 font-display text-[32px] leading-tight font-semibold text-ink">
              Passed: {summary.right} of {summary.total}
            </h1>
            <p className="m-0 text-[16px] text-ink-2">
              {summary.firstPass
                ? `That's your chapter ${chapter.n} plate: ${chapter.title}.`
                : `${chapter.title}, passed again.`}
            </p>
            {summary.firstPass ? (
              <ShareButton
                surface="road_test_passed"
                label="Share your plate"
                size="sm"
                payload={{
                  kind: "page",
                  path: THEORY_PATH,
                  title: `I passed chapter ${chapter.n} of the DriveRush theory course`,
                  text: `${chapter.title}: road test passed, ${summary.right} of ${summary.total}. Learning for the NTSA test? Try it free.`,
                }}
              />
            ) : null}
          </>
        ) : (
          <>
            <ChapterPlate n={chapter.n} size="lg" dim />
            <h1 className="m-0 font-display text-[32px] leading-tight font-semibold text-ink">
              {summary.right} of {summary.total}: not yet
            </h1>
            <p className="m-0 text-[16px] text-ink-2">
              You need {needs} right first time.{" "}
              {misses === 1
                ? "Your miss is in Mistakes."
                : `Your ${misses} misses are in Mistakes.`}{" "}
              Try again any time.
            </p>
          </>
        )}
        {summary.misses && summary.misses.length > 0 ? (
          <div className="w-full text-left">
            <p className="m-0 mb-2 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
              What you missed
            </p>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {summary.misses.map((m, i) => (
                <li
                  key={i}
                  className="rounded-soft border border-line bg-surface px-3 py-2.5"
                >
                  <span className="block text-[14px] font-bold text-ink">
                    {m.topic}
                  </span>
                  {m.reason ? (
                    <span className="mt-0.5 block text-[14px] leading-snug text-ink-2">
                      {said(m.reason)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
        <div className="flex w-full flex-col gap-3">
          {summary.passed && upNext && !upNext.sameChapter ? (
            <Button
              asChild
              size="lg"
              variant="ink"
              className="h-auto min-h-12 px-6 py-3 whitespace-normal"
            >
              <Link to={upNext.href}>
                <span className="min-w-0 text-balance">
                  Next chapter: {upNext.title}
                </span>
                <Icon icon={ArrowRightIcon} size={18} className="shrink-0" />
              </Link>
            </Button>
          ) : summary.passed && upNext ? (
            <Button
              asChild
              size="lg"
              variant="ink"
              className="h-auto min-h-12 px-6 py-3 whitespace-normal"
            >
              <Link to={upNext.href}>
                <span className="min-w-0 text-balance">
                  Still in this chapter: {upNext.title}
                </span>
                <Icon icon={ArrowRightIcon} size={18} className="shrink-0" />
              </Link>
            </Button>
          ) : null}
          {!summary.passed && misses > 0 ? (
            <Button asChild size="lg" variant="ink">
              <Link to={MISTAKES_PATH}>Fix your mistakes first</Link>
            </Button>
          ) : null}
          <Button
            type="button"
            size="lg"
            // One main action: with misses, putting them right comes first.
            variant={summary.passed || misses > 0 ? "paper" : "ink"}
            onClick={onAgain}
          >
            <Icon icon={RefreshIcon} size={18} />
            {summary.passed ? "Take it again" : "Try again"}
          </Button>
          {/* The chapter's practice outside the course: for signs, the
              whole chart on the sign trainer (owner, 2026-12-13). */}
          <DrillSlot
            drill={chapterDrill(chapter)}
            from={`road-test:${chapter.id}`}
          />
          <Button
            asChild
            size="lg"
            variant={summary.passed && !upNext ? "ink" : "paper"}
          >
            <Link to={chapterReturn(THEORY_PATH, chapter.id)}>
              Back to the course
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** A road test's rules, before its first question: the boss's door. */
function RoadTestStart({
  chapter,
  total,
  scenes,
  onStart,
}: {
  chapter: TheoryChapter;
  total: number;
  scenes: number;
  onStart: () => void;
}) {
  const exitTo = chapterReturn(THEORY_PATH, chapter.id);
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-5 text-center">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          Chapter {chapter.n}: road test
        </p>
        <ChapterPlate n={chapter.n} size="lg" dim />
        <h1 className="m-0 font-display text-[30px] leading-tight font-semibold text-ink">
          {chapter.title}
        </h1>
        <ul className="m-0 flex w-full list-none flex-col gap-2 p-0 text-left text-[15px]">
          {[
            `${total} questions from the whole chapter${scenes > 0 ? `, ${scenes} of them on the road` : ""}.`,
            `${roadTestNeeds(total)} right first time to pass and earn the plate.`,
            "One go each: no hints and no second tries.",
            "What you miss, and why, comes at the end.",
          ].map((line) => (
            <li
              key={line}
              className="flex items-start gap-2 rounded-soft border border-line bg-surface px-3 py-2.5"
            >
              <Icon
                icon={CheckIcon}
                size={18}
                className="mt-0.5 shrink-0 text-ink-2"
              />
              {line}
            </li>
          ))}
        </ul>
        <div className="flex w-full flex-col gap-3">
          <Button type="button" size="lg" variant="rush" onClick={onStart}>
            Start the road test
          </Button>
          <Button asChild size="lg" variant="paper">
            <Link to={exitTo}>Not yet</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function EmptySession({ kind }: { kind: SessionKind }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
      <div className="grid w-full max-w-sm gap-4 text-center">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          {COPY[kind].eyebrow}
        </p>
        <p className="m-0 text-[17px] text-ink">{COPY[kind].empty}</p>
        <Button asChild size="lg" variant="ink">
          <Link to={THEORY_PATH}>Back to the course</Link>
        </Button>
      </div>
    </div>
  );
}
