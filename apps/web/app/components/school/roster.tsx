/**
 * A school's students and how their practice is going, a page at a time:
 * search, a branch, a "show" filter (needs attention, ready, pass ending)
 * and a sort, all in the address (`school_roster` does the work). Each row
 * opens the student's page.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link, useLocation, useNavigation } from "react-router";

import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { SearchInput } from "~/components/list/search-input";
import { ReadinessBar } from "~/components/progress/learner-progress";
import type { RosterRow } from "~/database/schools/progress";
import { formatDuration, sinceDay } from "~/lib/progress/format";
import { PROGRESS_LIMITS } from "~/lib/progress/limits";
import { branchFilterOptions } from "~/lib/school/branches";
import { schoolPath } from "~/lib/school/nav";

const SHOW_OPTIONS = [
  { value: "all", label: "Everyone" },
  { value: "stuck", label: "Stuck" },
  {
    value: "inactive",
    label: `No practice for ${PROGRESS_LIMITS.inactiveDays} days`,
  },
  { value: "ready", label: "Ready for the test" },
  { value: "ending", label: "Pass ends this week" },
  { value: "ended", label: "Pass ended" },
  { value: "self_joined", label: "Joined by themselves" },
  { value: "invited", label: "Invited by the school" },
] as const;
// Current students (the default), or those whose pass ended over a month
// ago and lapsed invites (`private.link_is_current`), read only when asked.
const WHEN_OPTIONS = [
  { value: "current", label: "Current students" },
  { value: "past", label: "Past students" },
] as const;
const SORT_OPTIONS = [
  { value: "all", label: "Last practised" },
  { value: "readiness", label: "Readiness" },
  { value: "time", label: "Time practised" },
  { value: "name", label: "Name" },
] as const;

export function RosterFilters({
  summary,
  branches,
  assignedBranchIds = [],
}: {
  /** "18 students", or its place while the roster streams. */
  summary: React.ReactNode;
  /** The school's branches; a choice only when there are several. */
  branches: { id: string; name: string; is_active: boolean }[];
  /** The viewer's own branches, listed first and marked. */
  assignedBranchIds?: string[];
}) {
  return (
    <FilterBar
      params={["q", "show", "sort", "branch", "when"]}
      search={
        <SearchInput
          label="Search students"
          placeholder="Search by name or email"
        />
      }
      summary={summary}
    >
      <FilterSelect param="when" label="Students" options={WHEN_OPTIONS} />
      <FilterSelect param="show" label="Show" options={SHOW_OPTIONS} />
      {branches.length > 1 ? (
        <FilterSelect
          param="branch"
          label="Branch"
          options={branchFilterOptions(branches, assignedBranchIds, "all")}
        />
      ) : null}
      <FilterSelect param="sort" label="Sort" options={SORT_OPTIONS} />
    </FilterBar>
  );
}

/** The roster's card, shared with its skeleton. */
const ROSTER_CARD =
  "overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]";

/**
 * The roster before it is read (owner, 2026-12-05): as many rows as the
 * page will hold, each a student's frame at its most common size: the
 * name, the readiness bar, then the line of levels, time and when they
 * last practised (two lines on a phone, one from a tablet up).
 */
export function RosterSkeleton({ rows }: { rows: number }) {
  return (
    <SkeletonGroup label="Loading students">
      <ItemGroup aria-hidden className={ROSTER_CARD}>
        {Array.from({ length: rows }, (_, i) => (
          <Item
            key={i}
            className={
              i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
            }
          >
            <ItemContent className="gap-1.5">
              <span className="flex h-[18.56px] items-center">
                <Skeleton className="h-3.5 w-40 rounded-full bg-line" />
              </span>
              <Skeleton className="h-[19.5px] w-full max-w-sm rounded-full bg-line" />
              <span className="flex h-[33px] flex-col justify-center gap-[4.5px] sm:h-[16.5px]">
                <Skeleton className="h-2.5 w-4/5 rounded-full bg-line sm:w-3/5" />
                <Skeleton className="h-2.5 w-2/5 rounded-full bg-line sm:hidden" />
              </span>
            </ItemContent>
            <ItemActions>
              <Icon icon={ChevronRightIcon} size={18} className="text-ink-3" />
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </SkeletonGroup>
  );
}

function lastSeen(row: RosterRow) {
  if (!row.last_active_at) return "not practised yet";
  return `practised ${sinceDay(row.last_active_at)}`;
}

export function RosterList({
  schoolId,
  students,
  branchNames,
  filtered,
}: {
  schoolId: string;
  students: RosterRow[];
  branchNames: Map<string, string>;
  /** A search or filter is on (the empty state says so). */
  filtered: boolean;
}) {
  const navigation = useNavigation();
  const { search } = useLocation();
  const loading =
    navigation.state === "loading" &&
    navigation.location?.pathname === schoolPath(schoolId, "students");
  if (students.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
        {filtered
          ? "No student matches. Clear the filters."
          : "No student has joined yet. Add your class by email; each one shows here once they pay their pass."}
      </p>
    );
  }
  return (
    <ItemGroup
      aria-busy={loading}
      className={
        loading ? cn(ROSTER_CARD, "opacity-60 transition-opacity") : ROSTER_CARD
      }
    >
      {students.map((row, i) => (
        <Item
          key={row.link_id}
          asChild
          className={
            i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
          }
        >
          <Link
            to={`${schoolPath(schoolId, `students/${row.link_id}`)}${search}`}
            prefetch="intent"
          >
            <ItemContent className="gap-1.5">
              <ItemTitle className="flex flex-wrap items-center gap-2">
                <span className="truncate">{row.full_name ?? row.email}</span>
                {!row.pass_running ? (
                  <Badge variant="outline">Pass ended</Badge>
                ) : row.stuck_level_title ? (
                  <Badge variant="amber">Stuck</Badge>
                ) : null}
                {row.ready ? <Badge variant="green">Ready</Badge> : null}
                {row.source === "school_code" ? (
                  row.school_enrolled_at ? (
                    <Badge variant="outline">Enrolled by you</Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      title="They found you on DriveRush and paid a self-enrolment fee to DriveRush on top of your price. Your share is unchanged."
                    >
                      Joined by themselves
                    </Badge>
                  )
                ) : null}
                {/* They left the branch on /pass (owner, 2026-12-05): they
                    start at the first branch until the school moves them. */}
                {branchNames.size > 1 && row.branch_choice === "assigned" ? (
                  <Badge
                    variant="amber"
                    title="They did not pick a branch when they paid, so they start at your first branch. Move them if they train elsewhere."
                  >
                    Branch not picked
                  </Badge>
                ) : null}
              </ItemTitle>
              <ReadinessBar
                value={row.readiness}
                ready={row.ready}
                className="max-w-sm"
              />
              {/* Each part wraps whole on a phone, never mid-phrase. */}
              <ItemDescription className="flex flex-wrap gap-x-1">
                {[
                  `${row.levels_done} of ${row.levels_total} levels`,
                  formatDuration(row.total_seconds),
                  row.streak_days > 0 ? `${row.streak_days}-day streak` : null,
                  lastSeen(row),
                  row.stuck_level_title
                    ? `stuck on ${row.stuck_level_title}`
                    : null,
                  branchNames.size > 1
                    ? (branchNames.get(row.branch_id) ?? null)
                    : null,
                  row.added_by_name ? `added by ${row.added_by_name}` : null,
                ]
                  .filter(Boolean)
                  .map((part, j) => (
                    <span key={j} className="max-w-full truncate">
                      {j > 0 ? "· " : ""}
                      {part}
                    </span>
                  ))}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Icon icon={ChevronRightIcon} size={18} className="text-ink-3" />
            </ItemActions>
          </Link>
        </Item>
      ))}
    </ItemGroup>
  );
}
