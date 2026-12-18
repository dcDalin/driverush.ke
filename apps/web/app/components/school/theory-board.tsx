/**
 * How a school's current students are doing in theory (owner, 2026-12-03),
 * for the school's Theory page and the console's school Theory tab: every
 * lesson in course order (begun, finished, the mean best and first scores,
 * goes to finish it, the steps the class finds hardest), and one lesson
 * step by step (`?lesson=` keeps which, in the address). Learners can redo
 * a lesson to raise their score, so best and first go together tell a
 * teacher both how far they got and how hard it was at first.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowLeftIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
} from "@workspace/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { cn } from "@workspace/ui/lib/utils";
import { Link, useSearchParams } from "react-router";

import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { THEORY_COURSE } from "~/content/theory/course";
import type {
  schoolTheoryLesson,
  schoolTheoryOverview,
  TheoryLessonBlockRow,
  TheoryOverviewRow,
} from "~/database/schools/theory";
import type { Settled } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

/** "amber-too-close" as words: "Amber too close". */
export function stepWords(id: string): string {
  const words = id.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const pct = (n: number | null) => (n === null ? "–" : `${n}%`);

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-ink-3">–</span>;
  return (
    <Badge
      variant={score >= 90 ? "green" : score >= 70 ? "outline" : "amber"}
      className="tabular-nums"
    >
      {score}%
    </Badge>
  );
}

export function TheoryOverview({
  rows,
}: {
  rows: readonly TheoryOverviewRow[];
}) {
  const [params] = useSearchParams();
  const units = new Map<string, { title: string; rows: TheoryOverviewRow[] }>();
  for (const row of rows) {
    const unit = units.get(row.unit_id) ?? { title: row.unit_title, rows: [] };
    unit.rows.push(row);
    units.set(row.unit_id, unit);
  }
  const lessonHref = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("lesson", id);
    return `?${next.toString()}`;
  };
  if (rows.every((r) => r.learners_started === 0)) {
    return (
      <p className="m-0 rounded-soft border border-dashed border-line p-6 text-center text-[14.5px] text-ink-3">
        None of your current students has begun a theory lesson yet.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {[...units.entries()].map(([id, unit]) => (
        <Section key={id} title={unit.title}>
          <div className="overflow-x-auto rounded-soft border border-line">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lesson</TableHead>
                  <TableHead className="text-right">Begun</TableHead>
                  <TableHead className="text-right">Finished</TableHead>
                  <TableHead className="text-right">Best</TableHead>
                  <TableHead className="text-right">First go</TableHead>
                  <TableHead className="text-right">Goes</TableHead>
                  <TableHead>Hardest steps</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unit.rows.map((r) => (
                  <TableRow key={r.level_id}>
                    <TableCell className="min-w-44 font-semibold">
                      <Link
                        to={lessonHref(r.level_id)}
                        preventScrollReset
                        className="underline decoration-line underline-offset-4 hover:decoration-ink"
                      >
                        {r.title}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.learners_started}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.learners_finished}
                    </TableCell>
                    <TableCell className="text-right">
                      <ScoreBadge score={r.avg_best_score} />
                    </TableCell>
                    <TableCell className="text-right text-ink-2 tabular-nums">
                      {pct(r.avg_first_score)}
                    </TableCell>
                    <TableCell className="text-right text-ink-2 tabular-nums">
                      {r.avg_attempts === null ? "–" : r.avg_attempts}
                    </TableCell>
                    <TableCell className="min-w-48">
                      {r.hardest.length === 0 ? (
                        <span className="text-ink-3">–</span>
                      ) : (
                        <span className="flex flex-wrap gap-1.5">
                          {r.hardest.map((h) => (
                            <Badge
                              key={h.block_id}
                              variant="outline"
                              title={`${h.answers} learners, ${h.avg_first_score}% on the first go`}
                            >
                              {stepWords(h.block_id)} {h.avg_first_score}%
                            </Badge>
                          ))}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>
      ))}
    </div>
  );
}

/** The overview's columns, shared with its skeleton. */
const COLUMNS = ["Begun", "Finished", "Best", "First go", "Goes"] as const;

/**
 * The overview before it is read (owner, 2026-12-05): every chapter's
 * table with its lessons named for real (the course is code, and the
 * overview lists every lesson), and only the class's numbers and hardest
 * steps held.
 */
export function TheoryOverviewSkeleton() {
  return (
    <SkeletonGroup label="Loading theory" className="flex flex-col gap-8">
      {THEORY_COURSE.chapters.map((chapter) => (
        <Section key={chapter.id} title={chapter.title}>
          <div
            aria-hidden
            className="overflow-x-auto rounded-soft border border-line"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lesson</TableHead>
                  {COLUMNS.map((c) => (
                    <TableHead key={c} className="text-right">
                      {c}
                    </TableHead>
                  ))}
                  <TableHead>Hardest steps</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chapter.lessons.map((lesson) => (
                  <TableRow key={lesson.id}>
                    <TableCell className="min-w-44 font-semibold">
                      {lesson.title}
                    </TableCell>
                    {COLUMNS.map((c) => (
                      <TableCell key={c} className="text-right">
                        <Skeleton className="ml-auto h-3 w-8 rounded-full bg-line" />
                      </TableCell>
                    ))}
                    <TableCell className="min-w-48">
                      <Skeleton className="h-5 w-28 rounded-full bg-line" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>
      ))}
    </SkeletonGroup>
  );
}

export function TheoryLessonSteps({
  title,
  rows,
}: {
  title: string;
  rows: readonly TheoryLessonBlockRow[];
}) {
  const [params] = useSearchParams();
  const back = new URLSearchParams(params);
  back.delete("lesson");
  const backHref = back.size ? `?${back.toString()}` : "?";
  return (
    <div className="flex flex-col gap-4">
      <Button asChild variant="quiet" size="sm" className="self-start">
        <Link to={backHref} preventScrollReset>
          <Icon icon={ArrowLeftIcon} size={16} />
          All lessons
        </Link>
      </Button>
      <Section
        title={title}
        description="Each scored step: how the class did on the first go and at best, how many tries it took, and how often the answer had to be shown."
      >
        {rows.every((r) => r.learners_answered === 0) ? (
          <p className="m-0 text-[14.5px] text-ink-3">
            Nobody has answered this lesson's questions yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-soft border border-line">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Step</TableHead>
                  <TableHead className="text-right">Answered</TableHead>
                  <TableHead className="text-right">First go</TableHead>
                  <TableHead className="text-right">Best</TableHead>
                  <TableHead className="text-right">Tries</TableHead>
                  <TableHead className="text-right">Shown the answer</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow
                    key={r.block_id}
                    className={cn(
                      r.avg_first_score !== null &&
                        r.avg_first_score < 60 &&
                        "bg-danger-soft/40",
                    )}
                  >
                    <TableCell className="min-w-44">
                      <span className="mr-2 text-ink-3 tabular-nums">
                        {r.position}.
                      </span>
                      {stepWords(r.block_id)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.learners_answered}
                    </TableCell>
                    <TableCell className="text-right">
                      <ScoreBadge score={r.avg_first_score} />
                    </TableCell>
                    <TableCell className="text-right text-ink-2 tabular-nums">
                      {pct(r.avg_best_score)}
                    </TableCell>
                    <TableCell className="text-right text-ink-2 tabular-nums">
                      {r.avg_tries === null ? "–" : r.avg_tries}
                    </TableCell>
                    <TableCell className="text-right text-ink-2 tabular-nums">
                      {r.revealed_count}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  );
}

/** A school's theory read: the course, and one lesson's steps when asked. */
export type TheoryRead = {
  overview: Awaited<ReturnType<typeof schoolTheoryOverview>>;
  steps: Awaited<ReturnType<typeof schoolTheoryLesson>> | null;
};

/**
 * The class's numbers streamed in behind the course's tables (owner,
 * 2026-12-05), or this visit's last answer at the address (`seen`). The
 * dashboard's Theory page and the console's tab. A refused read (null)
 * shows nothing.
 */
export function StreamedTheory({
  seen,
  lesson,
  read,
}: {
  /** Where this visit keeps its last answer (`useSeen`). */
  seen: string;
  /** The lesson asked for (`?lesson=`), if any. */
  lesson: string | null;
  read: Promise<Settled<TheoryRead | null>>;
}) {
  const known = useSeen<TheoryRead>(seen);
  const body = ({ overview, steps }: TheoryRead) => {
    const title = overview.find((r) => r.level_id === lesson)?.title;
    return lesson && steps && title ? (
      <TheoryLessonSteps title={title} rows={steps} />
    ) : (
      <TheoryOverview rows={overview} />
    );
  };
  return (
    <Streamed
      resolve={read}
      fallback={
        known ? (
          body(known)
        ) : lesson ? (
          <SkeletonGroup label="Loading the lesson">
            <SkeletonRows rows={6} />
          </SkeletonGroup>
        ) : (
          <TheoryOverviewSkeleton />
        )
      }
    >
      {(theory) =>
        theory ? (
          <>
            <Seen name={seen} value={theory} />
            {body(theory)}
          </>
        ) : null
      }
    </Streamed>
  );
}
