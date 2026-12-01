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
import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { RefreshIcon } from "~/components/brand/icons";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import { Button } from "~/components/ui/button";
import { lessonById, THEORY_PATH } from "~/content/theory/course";
import { skillById } from "~/content/theory/skills";
import type { BlockInfo } from "~/lib/lesson/block-types";
import { loadLesson } from "~/lib/lesson/lesson-modules";
import type { LessonModule } from "~/lib/lesson/lesson-types";
import {
  pickMistakes,
  pickReview,
  type ReviewBlock,
  reviewKey,
} from "~/lib/lesson/review";
import { REVIEW_BLOCKS } from "~/lib/lesson/review-blocks.gen";
import { blockAnswered } from "~/lib/lesson/theory-events";
import {
  type BlockResult,
  gradeOf,
  type SavedLesson,
  useTheoryStore,
} from "~/lib/lesson/theory-store";
import { bumpPracticeStreak } from "~/lib/practice-streak";
import { useActiveTime } from "~/lib/progress/events/active-time";
import { playSfx } from "~/lib/sounds";

import { PlayerFrame, useBlockRunner } from "./block-runner";
import { LESSON_COMPONENTS } from "./lesson-components";
import { LessonScopeContext } from "./lesson-runtime";

export type SessionKind = "review" | "mistakes";

const COPY = {
  review: {
    eyebrow: "Review",
    title: "Keep it fresh",
    close: "Close the review",
    done: "Review done",
    empty:
      "A review asks questions you have already met. Finish a lesson or two first.",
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

export function SessionPlayer({ kind }: { kind: SessionKind }) {
  // Picked from this phone's progress: render after mount.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const [round, setRound] = React.useState(0);
  if (!mounted) return <LoadingPanel label="Picking your questions" />;
  return (
    <Session key={round} kind={kind} onAgain={() => setRound((r) => r + 1)} />
  );
}

function Session({
  kind,
  onAgain,
}: {
  kind: SessionKind;
  onAgain: () => void;
}) {
  const store = useTheoryStore.getState;
  const [items] = React.useState<ReviewBlock[]>(() =>
    kind === "review"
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
        const place = lessonById(id);
        return place
          ? [loadLesson(place.lesson.file).then((m) => [id, m] as const)]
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
      items={playable}
      modules={modules}
      onAgain={onAgain}
    />
  );
}

type Summary = {
  right: number;
  total: number;
  stronger: string[];
  streak: number | null;
};

function SessionRun({
  kind,
  items,
  modules,
  onAgain,
}: {
  kind: SessionKind;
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
    sound,
    answeredBefore: (id) => id in saved.blocks,
    onAnswer: (id, info, result: BlockResult, state, seconds) => {
      const item = byKey.get(id);
      if (!item) return;
      const block = { id: item.block, hash: info.hash, skills: info.skills };
      store().saveReview(item.lesson, block, result);
      blockAnswered(item.lesson, block, result, seconds, store().skills);
      if (gradeOf(result) === "knew") right.current += 1;
      setSaved((s) => ({
        ...s,
        blocks: { ...s.blocks, [id]: { ...result, hash: info.hash, state } },
      }));
    },
    onFinish: () => {
      if (sound) playSfx("complete");
      const after = store().skills;
      const stronger = [...new Set(items.flatMap((b) => b.skills))].filter(
        (id) => (after[id]?.box ?? 0) > (before.current[id]?.box ?? 0),
      );
      setSummary({
        right: right.current,
        total: items.length,
        stronger: stronger.map((id) => skillById(id)?.title ?? id),
        streak: bumpPracticeStreak()?.days ?? null,
      });
      window.scrollTo({ top: 0 });
    },
  });

  if (summary) {
    return <SessionDone kind={kind} summary={summary} onAgain={onAgain} />;
  }

  return (
    <PlayerFrame
      runner={runner}
      blocks={blocks}
      eyebrow={copy.eyebrow}
      title={copy.title}
      note={
        <p className="m-0 mt-2 text-[15px] text-ink-2">
          {items.length} questions from the lessons you have done.
        </p>
      }
      exitTo={THEORY_PATH}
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
        {summary.stronger.length > 0 ? (
          <div className="w-full rounded-soft border border-success-line bg-success-soft p-4 text-left">
            <p className="m-0 text-[13px] font-bold tracking-wide text-success-strong uppercase">
              Getting stronger
            </p>
            <ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-[15.5px] text-success-strong">
              {summary.stronger.map((title) => (
                <li key={title}>{title}</li>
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
