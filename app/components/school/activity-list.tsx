/**
 * A school's activity (owner, 2026-11-30): who did what, newest first, with
 * filters for what happened, the branch and (for the owner and staff) who
 * did it. One list for the school's dashboard and the console's school tab;
 * its params are prefixed (`awhat`, `abranch`, `awho`, `apage`) so they sit
 * beside a page's own.
 */
import { useNavigation } from "react-router";

import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import { Badge } from "~/components/ui/badge";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "~/components/ui/item";
import { Skeleton, SkeletonGroup } from "~/components/ui/skeleton";
import {
  ACTIVITY_PAGE_SIZE,
  type ActivityRow,
} from "~/database/schools/activity";
import { plural } from "~/lib/progress/format";
import {
  ACTIVITY_FILTERS,
  actorWords,
  eventWords,
} from "~/lib/school/activity";
import { cn } from "~/lib/utils";

const WHEN = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Nairobi",
});

export const ACTIVITY_KEYS = ["awhat", "abranch", "awho", "apage"] as const;

export function ActivityList({
  events,
  total,
  page,
  branches,
  people,
  path,
  empty,
}: {
  events: ActivityRow[];
  total: number;
  page: number;
  branches: { id: string; name: string }[];
  /** Who did it, as a filter: the owner and staff see everyone's. */
  people?: { id: string; name: string }[];
  /** The page's own path, to tell when its loader is busy. */
  path: string;
  empty: string;
}) {
  return (
    <section className={ACTIVITY_SECTION}>
      <h2 className="sr-only">Activity</h2>
      <ActivityFilters
        branches={branches}
        people={people}
        summary={plural(total, "event")}
      />
      <ActivityRows
        events={events}
        total={total}
        page={page}
        branches={branches}
        path={path}
        empty={empty}
      />
    </section>
  );
}

/** The list's section: its filters, then its rows (`ActivityList`). */
export const ACTIVITY_SECTION = "flex flex-col gap-4";

/** The filters: what, which branch, who; and how many match (`summary`). */
export function ActivityFilters({
  branches,
  people,
  summary,
}: {
  branches: { id: string; name: string }[];
  people?: { id: string; name: string }[];
  summary: React.ReactNode;
}) {
  return (
    <FilterBar
      params={["awhat", "abranch", "awho"]}
      pageKey="apage"
      summary={summary}
    >
      <FilterSelect
        param="awhat"
        pageKey="apage"
        label="What"
        options={ACTIVITY_FILTERS}
      />
      {branches.length > 1 ? (
        <FilterSelect
          param="abranch"
          pageKey="apage"
          label="Branch"
          options={[
            { value: "all", label: "All branches" },
            ...branches.map((b) => ({ value: b.id, label: b.name })),
          ]}
        />
      ) : null}
      {people && people.length > 1 ? (
        <FilterSelect
          param="awho"
          pageKey="apage"
          label="Who"
          options={[
            { value: "all", label: "Everyone" },
            ...people.map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
      ) : null}
    </FilterBar>
  );
}

/** The list's card, shared with its skeleton. */
const LIST_CARD =
  "overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]";

/** The events, or that there are none, and the pages. */
export function ActivityRows({
  events,
  total,
  page,
  branches,
  path,
  empty,
}: {
  events: ActivityRow[];
  total: number;
  page: number;
  branches: { id: string; name: string }[];
  path: string;
  empty: string;
}) {
  const navigation = useNavigation();
  const loading =
    navigation.state === "loading" && navigation.location?.pathname === path;
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name;
  return (
    <>
      {events.length === 0 ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
          {empty}
        </p>
      ) : (
        <ItemGroup
          aria-busy={loading}
          className={
            loading ? cn(LIST_CARD, "opacity-60 transition-opacity") : LIST_CARD
          }
        >
          {events.map((e, i) => (
            <Item
              key={e.event_id}
              className={
                i > 0
                  ? "rounded-none border-t border-line-soft"
                  : "rounded-none"
              }
            >
              <ItemContent className="gap-1">
                <ItemTitle className="flex flex-wrap items-center gap-2 font-normal">
                  <span>
                    <span className="font-semibold">{actorWords(e)}</span>{" "}
                    {eventWords(e, branchName)}
                  </span>
                  {e.actor_role === "staff" ? (
                    <Badge variant="outline">DriveRush</Badge>
                  ) : null}
                </ItemTitle>
                <ItemDescription>
                  <time dateTime={e.occurred_at}>
                    {WHEN.format(new Date(e.occurred_at))}
                  </time>
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      )}
      <PaginationBar
        page={page}
        pageSize={ACTIVITY_PAGE_SIZE}
        totalCount={total}
        pageKey="apage"
        noun={["event", "events"]}
      />
    </>
  );
}

/**
 * The events before they are read (owner, 2026-12-05): rows in an
 * event's frame at its most common size (who did what, one line; when).
 */
export function ActivityRowsSkeleton({ rows }: { rows: number }) {
  return (
    <SkeletonGroup label="Loading activity">
      <ItemGroup aria-hidden className={LIST_CARD}>
        {Array.from({ length: rows }, (_, i) => (
          <Item
            key={i}
            className={
              i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
            }
          >
            <ItemContent className="gap-1">
              <span className="flex h-[18.56px] items-center">
                <Skeleton className="h-3 w-3/5 rounded-full bg-line" />
              </span>
              <span className="flex h-[16.5px] items-center">
                <Skeleton className="h-2.5 w-28 rounded-full bg-line" />
              </span>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </SkeletonGroup>
  );
}
