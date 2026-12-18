/**
 * One learner's practice, in full: the figures, twelve weeks of practice,
 * the board course unit by unit, the tasks that give them trouble, their
 * mistakes by road rule, mock tests and signs. Shared by a school's student
 * page and the console's learner page; it only draws what it is given.
 */
import { faultName } from "@workspace/board-core/fault-names";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronDownIcon,
  DoneIcon,
  StarIcon,
  WarningIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/ui/collapsible";
import { Progress } from "@workspace/ui/components/ui/progress";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import { Section, StatTile } from "~/components/console/shell";
import type {
  DetailLevel,
  ProgressFigures,
  TheoryDetail,
  TrackDetail,
} from "~/database/schools/progress";
import { kenyaDay } from "~/lib/daily-drive";
import { kenyaDates } from "~/lib/kenya-dates";
import { formatDuration, plural, sinceDay } from "~/lib/progress/format";
import { PROGRESS_LIMITS } from "~/lib/progress/limits";
import { SIGN_COUNT } from "~/lib/road-signs";

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

/** Readiness as a bar, green once ready for the test. */
export function ReadinessBar({
  value,
  ready,
  className,
}: {
  value: number;
  ready: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Progress
        value={value}
        tone={ready ? "green" : "rush"}
        showTicks={false}
        className="h-2"
        aria-label={`Readiness ${value}%`}
      />
      <span className="w-10 shrink-0 text-right text-[13px] font-semibold tabular-nums">
        {value}%
      </span>
    </div>
  );
}

function StatusBadges({ summary }: { summary: ProgressFigures }) {
  const inactiveDays = PROGRESS_LIMITS.inactiveDays;
  const lastAt = summary.last_active_at
    ? Date.parse(summary.last_active_at)
    : null;
  const inactive =
    lastAt === null || Date.now() - lastAt > inactiveDays * 86_400_000;
  return (
    <div className="flex flex-wrap gap-2">
      {summary.ready ? <Badge variant="green">Ready for the test</Badge> : null}
      {summary.stuck_level_title ? (
        <Badge variant="amber">Stuck on {summary.stuck_level_title}</Badge>
      ) : null}
      {inactive ? (
        <Badge variant="outline">
          {lastAt === null
            ? "Not practised yet"
            : `No practice for ${inactiveDays}+ days`}
        </Badge>
      ) : null}
      {summary.test_result === "passed" ? (
        <Badge variant="green">Passed the NTSA test</Badge>
      ) : summary.test_date ? (
        <Badge variant="blue">
          NTSA test {DATE.format(new Date(summary.test_date))}
          {summary.test_result === "failed" ? " (not passed)" : ""}
        </Badge>
      ) : null}
    </div>
  );
}

/** Time on a trainer, for a tile's note. */
function practiceNote(seconds = 0) {
  return seconds > 0 ? `${formatDuration(seconds)} practising` : "not yet";
}

function Figures({ summary }: { summary: ProgressFigures }) {
  const mock =
    summary.mock_best_total !== null && summary.mock_best_clean !== null
      ? `${summary.mock_best_clean} of ${summary.mock_best_total}`
      : "none";
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
      <StatTile
        label="Readiness"
        value={`${summary.readiness}%`}
        tone={summary.ready ? "good" : "neutral"}
        note={`${summary.levels_done} of ${summary.levels_total} levels`}
      />
      <StatTile
        label="Practised"
        value={formatDuration(summary.total_seconds)}
        note={plural(summary.practice_days, "day")}
      />
      <StatTile
        label="Streak"
        value={plural(summary.streak_days, "day")}
        note={`best ${summary.best_streak}`}
      />
      <StatTile
        label="Last practised"
        value={sinceDay(summary.last_active_at)}
        tone={summary.last_active_at ? "neutral" : "warn"}
      />
      <StatTile
        label="Best mock test"
        value={mock}
        note={`${plural(summary.mock_count, "mock test")} taken`}
      />
      <StatTile
        label="Signs mastered"
        value={summary.signs_mastered}
        note={`of ${SIGN_COUNT}`}
      />
      {summary.theory_total ? (
        <StatTile
          label="Theory lessons"
          value={`${summary.theory_done ?? 0} of ${summary.theory_total}`}
          note={[
            summary.theory_score != null
              ? `scoring ${summary.theory_score}%`
              : "none finished yet",
            summary.road_tests_total
              ? `${summary.road_tests_passed ?? 0} of ${summary.road_tests_total} road tests`
              : null,
          ]
            .filter(Boolean)
            .join(", ")}
        />
      ) : null}
      {summary.signs_graded !== undefined ? (
        <StatTile
          label="Sign practice"
          value={plural(summary.signs_graded, "sign")}
          note={practiceNote(summary.sign_seconds)}
        />
      ) : null}
      {summary.drill_answered !== undefined ? (
        <StatTile
          label="Theory drill"
          value={plural(summary.drill_answered, "question")}
          note={practiceNote(summary.drill_seconds)}
        />
      ) : null}
    </div>
  );
}

const SHADE = [
  "bg-paper-2",
  "bg-success-soft",
  "bg-success/60",
  "bg-success",
  "bg-success-strong",
] as const;

function shade(minutes: number) {
  if (minutes <= 0) return SHADE[0];
  if (minutes < 10) return SHADE[1];
  if (minutes < 30) return SHADE[2];
  if (minutes < 60) return SHADE[3];
  return SHADE[4];
}

/** Twelve weeks of practice, a square a day, darker for more minutes. */
export function PracticeCalendar({
  days,
}: {
  days: { day: string; minutes: number }[];
}) {
  const byDay = new Map(days.map((d) => [d.day, d.minutes]));
  const today = kenyaDay(Date.now());
  const todayMs = Date.parse(today);
  // Columns are weeks, Monday at the top; the last column holds today.
  const weekday = (new Date(todayMs).getUTCDay() + 6) % 7;
  const start = todayMs - (11 * 7 + weekday) * 86_400_000;
  const cells: { day: string; minutes: number; future: boolean }[] = [];
  for (let i = 0; i < 12 * 7; i += 1) {
    const at = start + i * 86_400_000;
    const day = new Date(at).toISOString().slice(0, 10);
    cells.push({ day, minutes: byDay.get(day) ?? 0, future: at > todayMs });
  }
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  return (
    <div className="flex flex-col gap-2">
      <div
        className="grid w-fit grid-flow-col grid-rows-7 gap-1"
        role="img"
        aria-label={`${plural(days.length, "day")} practised in twelve weeks, ${formatDuration(total * 60)} in all`}
      >
        {cells.map((cell) => (
          <span
            key={cell.day}
            title={`${DATE.format(new Date(cell.day))}: ${cell.minutes ? `${cell.minutes} min` : "no practice"}`}
            className={cn(
              "size-3 rounded-[3px] sm:size-3.5",
              cell.future ? "bg-transparent" : shade(cell.minutes),
            )}
          />
        ))}
      </div>
      <p className="m-0 flex items-center gap-1.5 text-[12px] text-ink-3">
        Less
        {SHADE.map((s) => (
          <span key={s} className={cn("size-2.5 rounded-[2px]", s)} />
        ))}
        More
      </p>
    </div>
  );
}

function LevelRow({ level }: { level: DetailLevel }) {
  const done = level.status === "done";
  return (
    <li className="flex items-center gap-3 px-3 py-2 text-[14px]">
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
          done
            ? "bg-state-done text-state-done-foreground"
            : level.status === "started"
              ? "bg-state-now-soft text-ink"
              : "bg-paper-2 text-ink-3",
        )}
        aria-hidden
      >
        {done ? <Icon icon={DoneIcon} size={14} /> : level.n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate", !done && "text-ink-2")}>
          {level.title}
        </span>
        <span className="text-[12.5px] text-ink-3">
          {done
            ? level.before_joining
              ? "Done before joining"
              : level.done_at
                ? `Done ${DATE.format(new Date(level.done_at))}`
                : "Done"
            : level.status === "started"
              ? "Started"
              : "Not started"}
          {level.attempts > 0
            ? ` · ${plural(level.attempts, "try", "tries")}`
            : ""}
          {level.updated ? " · updated since" : ""}
        </span>
      </div>
      {level.kind === "drive" && level.stars ? (
        <span
          className="flex shrink-0 gap-0.5 text-amber"
          aria-label={`${level.stars} of 3 stars`}
        >
          {[1, 2, 3].map((n) => (
            <Icon
              key={n}
              icon={StarIcon}
              size={14}
              className={n <= (level.stars ?? 0) ? "" : "opacity-25"}
            />
          ))}
        </span>
      ) : null}
    </li>
  );
}

/** The course unit by unit; a unit opens to its levels. */
export function LevelsByUnit({ units }: { units: TrackDetail["units"] }) {
  return (
    <div className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
      {units.map((unit) => {
        const done = unit.levels.filter((l) => l.status === "done").length;
        return (
          <Collapsible key={unit.id}>
            <CollapsibleTrigger className="group flex w-full items-center gap-3 px-3 py-3 text-left outline-none focus-visible:bg-paper-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate font-semibold">{unit.title}</span>
                <Progress
                  value={(done / Math.max(1, unit.levels.length)) * 100}
                  tone={done === unit.levels.length ? "green" : "rush"}
                  showTicks={false}
                  className="h-1.5"
                  aria-hidden
                />
              </div>
              <span className="shrink-0 text-[13px] text-ink-3 tabular-nums">
                {done}/{unit.levels.length}
              </span>
              <Icon
                icon={ChevronDownIcon}
                size={16}
                className="shrink-0 transition-transform group-data-[state=open]:rotate-180"
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="m-0 list-none border-t border-line p-0">
                {unit.levels.map((level) => (
                  <LevelRow key={level.id} level={level} />
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        );
      })}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 rounded-lg border border-dashed border-line px-4 py-6 text-center text-[14px] text-ink-3">
      {children}
    </p>
  );
}

function Trouble({ detail }: { detail: TrackDetail }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="Tasks giving trouble"
        description="Driving tasks with the most failed tries."
      >
        {detail.weakest.length === 0 ? (
          <Empty>No failed tries yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-lg border border-line bg-surface p-0">
            {detail.weakest.map((task) => (
              <li
                key={task.challenge_id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]"
              >
                <span className="min-w-0 truncate">{task.title}</span>
                <span className="shrink-0 text-[13px] text-ink-3 tabular-nums">
                  {task.passes > 0
                    ? `${task.fails} failed, then passed`
                    : `${plural(task.fails_since_pass, "failed try", "failed tries")}, not passed`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section
        title="Mistakes by road rule"
        description="Every mistake on the board, counted by the rule broken."
      >
        {detail.faults.length === 0 ? (
          <Empty>No mistakes yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 rounded-lg border border-line bg-surface p-3">
            {detail.faults.map((fault) => {
              const top = detail.faults[0]?.count ?? 1;
              return (
                <li
                  key={fault.rule}
                  className="flex flex-col gap-1 text-[14px]"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {fault.serious > 0 ? (
                        <Icon
                          icon={WarningIcon}
                          size={14}
                          className="shrink-0 text-warning-strong"
                          aria-label="Ends the attempt"
                        />
                      ) : null}
                      <span className="truncate">{faultName(fault.rule)}</span>
                    </span>
                    <span className="shrink-0 text-ink-3 tabular-nums">
                      {fault.count}
                    </span>
                  </span>
                  <span
                    className="h-1.5 rounded-full bg-warning"
                    style={{ width: `${(fault.count / top) * 100}%` }}
                    aria-hidden
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

function MocksAndSigns({ detail }: { detail: TrackDetail }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="Mock tests"
        description={`Five tasks, as the examiner sets them; ${PROGRESS_LIMITS.mockPassClean} driven clean is a pass.`}
      >
        {detail.mocks.length === 0 ? (
          <Empty>No mock test yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-lg border border-line bg-surface p-0">
            {detail.mocks.map((mock) => (
              <li
                key={mock.at}
                className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]"
              >
                <span>{DATE.format(new Date(mock.at))}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">
                    {mock.clean} of {mock.total} clean
                  </span>
                  <Badge variant={mock.passed ? "green" : "outline"}>
                    {mock.passed ? "Pass" : "Not yet"}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section
        title="Road signs"
        description="Signs mastered in either trainer, by kind."
      >
        {detail.signs.length === 0 ? (
          <Empty>No signs practised yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 rounded-lg border border-line bg-surface p-3">
            {detail.signs.map((group) => (
              <li
                key={group.category}
                className="flex flex-col gap-1 text-[14px]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate capitalize">
                    {group.category.replace(/-/g, " ")}
                  </span>
                  <span className="shrink-0 text-ink-3 tabular-nums">
                    {group.mastered}/{group.total}
                  </span>
                </span>
                <Progress
                  value={(group.mastered / Math.max(1, group.total)) * 100}
                  tone="green"
                  showTicks={false}
                  className="h-1.5"
                  aria-hidden
                />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

const LESSON_BADGE = {
  done: { label: "Done", variant: "green" },
  started: { label: "Started", variant: "outline" },
  todo: { label: "Not started", variant: "outline" },
} as const;

/** The theory course: each chapter's lessons, and the weakest skills. */
function Theory({ theory }: { theory: TheoryDetail }) {
  return (
    <Section
      title="Theory"
      description="Each chapter's lessons, with the best score in a finished one (and how many goes it took: learners can redo a lesson), and the skills this learner finds hardest."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          {theory.chapters.map((chapter) => (
            <div
              key={chapter.id}
              className="rounded-lg border border-line bg-surface p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
                  {chapter.title}
                </p>
                {chapter.road_test ? (
                  <Badge
                    variant={chapter.road_test.passed ? "green" : "outline"}
                  >
                    {chapter.road_test.passed
                      ? "Road test passed"
                      : "Road test not yet"}
                  </Badge>
                ) : null}
              </div>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {chapter.lessons.map((lesson) => {
                  const badge = LESSON_BADGE[lesson.status];
                  return (
                    <li
                      key={lesson.id}
                      className="flex items-center justify-between gap-2 text-[14px]"
                    >
                      <span className="truncate">{lesson.title}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        {lesson.status === "done" ? (
                          <span
                            className="text-ink-3 tabular-nums"
                            title={
                              lesson.finished_attempts
                                ? `Best ${lesson.best_score ?? lesson.score}%, first go ${lesson.first_score ?? "?"}%, mean ${lesson.average_score ?? "?"}% over ${lesson.finished_attempts} ${lesson.finished_attempts === 1 ? "go" : "goes"}`
                                : undefined
                            }
                          >
                            {(lesson.best_score ?? lesson.score) != null
                              ? `${lesson.best_score ?? lesson.score}%`
                              : null}
                            {(lesson.finished_attempts ?? 0) > 1
                              ? ` · ${lesson.finished_attempts} goes`
                              : null}
                          </span>
                        ) : null}
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-line bg-surface p-3">
          <p className="m-0 mb-2 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
            Weakest skills
          </p>
          {theory.weak_skills.length === 0 ? (
            <Empty>No weak skills yet.</Empty>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {theory.weak_skills.map((skill) => (
                <li
                  key={skill.id}
                  className="flex items-center justify-between gap-2 text-[14px]"
                >
                  <span className="truncate">{skill.title}</span>
                  <span className="shrink-0 text-ink-3 tabular-nums">
                    {skill.right_first} of {skill.answers} right first time
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Section>
  );
}

/** Everything about one learner's practice on one track. */
export function LearnerProgress({
  summary,
  detail,
}: {
  summary: ProgressFigures;
  detail: TrackDetail;
}) {
  return (
    <div className="flex flex-col gap-6">
      <StatusBadges summary={summary} />
      <Figures summary={summary} />
      <Section
        title="Practice"
        description={
          summary.next_level_title
            ? `Next up: ${summary.next_level_title}.`
            : "The last twelve weeks."
        }
      >
        <div className="overflow-x-auto rounded-lg border border-line bg-surface p-3">
          <PracticeCalendar days={detail.days} />
        </div>
      </Section>
      <Section
        title="The board course"
        description="Each unit's levels: done, started or not started. A driving level shows its best stars."
      >
        <LevelsByUnit units={detail.units} />
      </Section>
      {detail.theory && detail.theory.chapters.length > 0 ? (
        <Theory theory={detail.theory} />
      ) : null}
      <Trouble detail={detail} />
      <MocksAndSigns detail={detail} />
    </div>
  );
}
