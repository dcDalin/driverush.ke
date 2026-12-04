/**
 * How a school's current students are doing in theory (owner, 2026-12-03),
 * for the school's Theory page and the console's school Theory tab: every
 * lesson in course order (begun, finished, the mean best and first scores,
 * goes to finish it, the steps the class finds hardest), and one lesson
 * step by step (`?lesson=` keeps which, in the address). Learners can redo
 * a lesson to raise their score, so best and first go together tell a
 * teacher both how far they got and how hard it was at first.
 */
import { Link, useSearchParams } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ArrowLeftIcon } from "~/components/brand/icons";
import { Section } from "~/components/console/shell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import type {
  TheoryLessonBlockRow,
  TheoryOverviewRow,
} from "~/database/schools/theory";
import { cn } from "~/lib/utils";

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
