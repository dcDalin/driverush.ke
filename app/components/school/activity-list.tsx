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
  const navigation = useNavigation();
  const loading =
    navigation.state === "loading" && navigation.location?.pathname === path;
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="sr-only">Activity</h2>
      <FilterBar
        params={["awhat", "abranch", "awho"]}
        pageKey="apage"
        summary={plural(total, "event")}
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
      {events.length === 0 ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
          {empty}
        </p>
      ) : (
        <ItemGroup
          aria-busy={loading}
          className={
            loading
              ? "overflow-hidden rounded-3xl border border-line bg-surface opacity-60 shadow-[0_3px_0_0_var(--color-paper-lip)] transition-opacity"
              : "overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]"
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
    </section>
  );
}
