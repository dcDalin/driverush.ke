/**
 * A school's activity (owner, 2026-11-30): who did what, newest first, with
 * filters for what happened, the branch and (for the owner and staff) who
 * did it. One list for the school's dashboard and the console's school tab;
 * its params are prefixed (`awhat`, `abranch`, `awho`, `apage`) so they sit
 * beside a page's own.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useNavigation } from "react-router";

import { Streamed } from "~/components/data/streamed";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import type { listSchoolActivity } from "~/database/schools/activity";
import {
  ACTIVITY_PAGE_SIZE,
  type ActivityRow,
} from "~/database/schools/activity";
import { kenyaDates } from "~/lib/kenya-dates";
import { countLabel } from "~/lib/list-count";
import {
  ACTIVITY_FILTERS,
  actorWords,
  eventWords,
} from "~/lib/school/activity";
import type { Settled } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

const WHEN = kenyaDates({
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Nairobi",
});

export const ACTIVITY_KEYS = ["awhat", "abranch", "awho", "apage"] as const;

/** One page of a school's events, as the page's loader streams it. */
export type ActivityPage = NonNullable<
  Awaited<ReturnType<typeof listSchoolActivity>> & { page: number }
>;

/**
 * The filters at once; the events streamed behind their rows (owner,
 * 2026-12-05), or this visit's last answer at the address (`seen`). The
 * dashboard's Activity page and the console's tab.
 */
export function StreamedActivity({
  seen,
  expected = null,
  list,
  branches,
  people,
  path,
  empty,
}: {
  /** Where this visit keeps its last answer (`useSeen`). */
  seen: string;
  list: Promise<Settled<ActivityPage | null>>;
  /** The rows to hold while it streams, when known (`expectedActivity`). */
  expected?: number | null;
  branches: { id: string; name: string }[];
  people?: { id: string; name: string }[];
  path: string;
  empty: string;
}) {
  const known = useSeen<ActivityPage>(seen);
  const rows = (read: ActivityPage) => (
    <ActivityRows
      events={read.events}
      total={read.total}
      page={read.page}
      branches={branches}
      path={path}
      empty={empty}
    />
  );
  return (
    <section className={ACTIVITY_SECTION}>
      <h2 className="sr-only">Activity</h2>
      <ActivityFilters
        branches={branches}
        people={people}
        summary={
          <Streamed
            resolve={list}
            fallback={
              known ? (
                countLabel(known, "event")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(read) => (read ? countLabel(read, "event") : null)}
          </Streamed>
        }
      />
      <Streamed
        resolve={list}
        fallback={
          known ? rows(known) : <ActivityRowsSkeleton rows={expected || 8} />
        }
      >
        {(read) =>
          read ? (
            <>
              <Seen name={seen} value={read} />
              {rows(read)}
            </>
          ) : null
        }
      </Streamed>
    </section>
  );
}

/** The list's section: its filters, then its rows (`StreamedActivity`). */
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
const BAR =
  "dr-skeleton rounded-full bg-line box-decoration-clone text-transparent";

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
            {/* A typical event in the row's own type, unseen, so it
                wraps as the real ones do on a phone. */}
            <ItemContent className="gap-1">
              <ItemTitle className="flex flex-wrap items-center gap-2 font-normal">
                <span className={BAR}>
                  The school's owner added a student to Nairobi CBD
                </span>
              </ItemTitle>
              <ItemDescription>
                <span className={BAR}>5 Dec, 17:25</span>
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </SkeletonGroup>
  );
}
