/**
 * `/console/learners`: every learner with an account, with or without a
 * school (owner, 2026-11-30), a page at a time: search by name or email;
 * filter by school (one, any, none), activity and paying; sort. All in the
 * address. Each row opens the learner (`learners/:userId`).
 */
import { data, Link, useLocation, useNavigation } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ChevronRightIcon } from "~/components/brand/icons";
import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import { SearchInput } from "~/components/list/search-input";
import { ReadinessBar } from "~/components/progress/learner-progress";
import { Badge } from "~/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "~/components/ui/item";
import { Skeleton, SkeletonGhost } from "~/components/ui/skeleton";
import {
  type LearnerRow,
  LEARNERS_PAGE_SIZE,
  listLearners,
} from "~/database/console/learners";
import { orThrow } from "~/database/result";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { countLabel } from "~/lib/list-count";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { formatDuration, sinceDay } from "~/lib/progress/format";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";
import { LearnerFiltersSchema } from "~/schemas/console";

import type { Route } from "./+types/learners";

export function meta() {
  return [
    { title: "Learners | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const f = LearnerFiltersSchema.parse(Object.fromEntries(url.searchParams));
  // The schools (the filter's choices) are quick and hold the page; the
  // learners stream in behind a page of rows (owner, 2026-12-05).
  const list = stream(
    listLearners(supabase, {
      search: f.q,
      school: f.school,
      scope: f.scope,
      activity: f.activity,
      paid: f.paid,
      sort: f.sort,
      page: f.page,
    }).then((read) => ({ ...read, page: Math.min(f.page, read.pages) })),
  );
  const schools = await supabase
    .from("schools")
    .select("id, name")
    .eq("status", "active")
    .order("name")
    .then(orThrow);
  return data({ list, schools }, { headers });
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

const SCOPE = [
  { value: "all", label: "With or without a school" },
  { value: "school", label: "With a school" },
  { value: "none", label: "No school" },
] as const;
const ACTIVITY = [
  { value: "all", label: "Any activity" },
  { value: "active", label: "Practised this week" },
  { value: "inactive", label: "Not this week" },
  { value: "never", label: "Never practised" },
] as const;
const PAID = [
  { value: "all", label: "Paying or not" },
  { value: "yes", label: "A pass runs" },
  { value: "no", label: "No pass" },
] as const;
const SORT = [
  { value: "all", label: "Last practised" },
  { value: "joined", label: "Newest" },
  { value: "readiness", label: "Readiness" },
  { value: "time", label: "Time practised" },
  { value: "name", label: "Name" },
] as const;

type LearnersPage = Awaited<ReturnType<typeof listLearners>> & {
  page: number;
};

/** A learner as a waiting row is drawn: typical words, one page of them. */
const STAND_IN: LearnersPage = {
  learners: Array.from(
    { length: LEARNERS_PAGE_SIZE },
    (_, i) =>
      ({
        user_id: String(i),
        full_name: "A learner's name",
        email: "learner.name@gmail.com",
        // Most learners in the console hold a pass: its badge sets the
        // title line's height.
        paying: true,
        ready: false,
        readiness: 40,
        schools: ["A driving school"],
        levels_done: 12,
        levels_total: 59,
        total_seconds: 5400,
        last_active_at: null,
      }) as unknown as LearnerRow,
  ),
  total: LEARNERS_PAGE_SIZE * 10,
  capped: false,
  pages: 10,
  page: 1,
};

export default function ConsoleLearners({ loaderData }: Route.ComponentProps) {
  const known = useSeen<LearnersPage>("console-learners");
  if ("gated" in loaderData) return null;
  const { list } = loaderData;
  return (
    <>
      <PageHeader
        title="Learners"
        description="Everyone with an account, with or without a school. A row opens the learner."
      />
      <FilterBar
        params={["q", "school", "scope", "activity", "paid", "sort"]}
        search={
          <SearchInput
            label="Search learners"
            placeholder="Search by name or email"
          />
        }
        summary={
          <Streamed
            resolve={list}
            fallback={
              known ? (
                countLabel(known, "learner")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(read) => countLabel(read, "learner")}
          </Streamed>
        }
      >
        <FilterSelect
          param="school"
          label="School"
          options={[
            { value: "all", label: "Every school" },
            ...loaderData.schools.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <FilterSelect param="scope" label="School or not" options={SCOPE} />
        <FilterSelect param="activity" label="Activity" options={ACTIVITY} />
        <FilterSelect param="paid" label="Pass" options={PAID} />
        <FilterSelect param="sort" label="Sort" options={SORT} />
      </FilterBar>
      <Streamed
        resolve={list}
        fallback={
          known ? (
            <LearnerRows list={known} />
          ) : (
            <SkeletonGhost label="Loading learners" className="contents">
              <LearnerRows list={STAND_IN} />
            </SkeletonGhost>
          )
        }
      >
        {(read) => (
          <>
            <Seen name="console-learners" value={read} />
            <LearnerRows list={read} />
          </>
        )}
      </Streamed>
    </>
  );
}

/** One page of learners, each opening the learner, and the pages. */
function LearnerRows({ list }: { list: LearnersPage }) {
  const { search } = useLocation();
  const navigation = useNavigation();
  const loading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/console/learners";
  return (
    <>
      {list.learners.length === 0 ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
          No learner matches. Clear the filters.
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
          {list.learners.map((l, i) => (
            <Item
              key={l.user_id}
              asChild
              className={
                i > 0
                  ? "rounded-none border-t border-line-soft"
                  : "rounded-none"
              }
            >
              <Link
                to={`/console/learners/${l.user_id}${search}`}
                prefetch="intent"
              >
                <ItemContent className="gap-1.5">
                  <ItemTitle className="flex flex-wrap items-center gap-2">
                    <span className="truncate">{l.full_name ?? l.email}</span>
                    {l.paying ? <Badge variant="green">Pass</Badge> : null}
                    {l.ready ? <Badge variant="blue">Ready</Badge> : null}
                  </ItemTitle>
                  <ReadinessBar
                    value={l.readiness}
                    ready={l.ready}
                    className="max-w-sm"
                  />
                  <ItemDescription className="flex flex-wrap gap-x-1">
                    {[
                      l.full_name ? l.email : null,
                      l.schools.length ? l.schools.join(", ") : "no school",
                      `${l.levels_done} of ${l.levels_total} levels`,
                      formatDuration(l.total_seconds),
                      l.last_active_at
                        ? `practised ${sinceDay(l.last_active_at)}`
                        : "not practised yet",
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
                  <Icon
                    icon={ChevronRightIcon}
                    size={18}
                    className="text-ink-3"
                  />
                </ItemActions>
              </Link>
            </Item>
          ))}
        </ItemGroup>
      )}
      <PaginationBar
        page={list.page}
        pageSize={LEARNERS_PAGE_SIZE}
        totalCount={list.total}
        noun={["learner", "learners"]}
      />
    </>
  );
}
