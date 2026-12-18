/**
 * `/console/liveries` (owner, 2026-12-16): every school's cars on the board,
 * a page of liveries at a time. Live ones and drafts by default (retired
 * ones when asked), searched by the school's name, all of each school's
 * vehicles or one vehicle across every school (`?car=`), all in the
 * address. A car opens the school's Livery tab on that livery and car, to
 * turn it round in 3D; Preview opens it on the board.
 *
 * Staff read every livery (row level security); the pictures are taken in
 * the browser, one hidden canvas for the page (`CarStillsHost`).
 */
import { BOARD_CARS, type BoardCarId } from "@workspace/board-core/cars";
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowOutIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { data, Link } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import { SearchInput } from "~/components/list/search-input";
import {
  CarStillPicture,
  CarStillsHost,
} from "~/components/livery/fleet-gallery";
import { FLEET_PAGE_SIZE, listFleet } from "~/database/schools/fleet";
import { getRequestClient } from "~/lib/auth/require.server";
import { stillJob } from "~/lib/board/car-stills";
import {
  type FleetLivery,
  type FleetSchool,
  toFleetLivery,
} from "~/lib/board/fleet";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { getServerEnv } from "~/lib/env/env.server";
import { kenyaDate } from "~/lib/kenya-dates";
import { plural } from "~/lib/progress/format";
import { stream } from "~/lib/stream";
import { LiveryFiltersSchema } from "~/schemas/console";

import type { Route } from "./+types/liveries";

export function meta() {
  return [
    { title: "Liveries | Console | DriveRush" },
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
  const filters = LiveryFiltersSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  const base = getServerEnv().SUPABASE_URL;
  const list = stream(
    listFleet(supabase, {
      search: filters.q,
      status: filters.status,
      page: filters.page,
    }).then((read) => ({
      ...read,
      liveries: read.liveries.map((row) => ({
        school: row.school,
        livery: toFleetLivery(row, base),
      })),
    })),
  );
  return data({ list, car: filters.car }, { headers });
}

type Shown = { school: FleetSchool; livery: FleetLivery };

const STATUS_OPTIONS = [
  { value: "all", label: "Live and drafts" },
  { value: "live", label: "Live" },
  { value: "draft", label: "Drafts" },
  { value: "retired", label: "Retired" },
] as const;

const CAR_OPTIONS = [
  { value: "all", label: "Every vehicle" },
  ...BOARD_CARS.map((c) => ({ value: c.id, label: c.label })),
];

const STATUS_BADGE = {
  live: "green",
  draft: "amber",
  retired: "outline",
} as const;

function day(iso: string) {
  return kenyaDate(new Date(iso), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** The school's Livery tab on this livery, a car open when given. */
function tabTo(shown: Shown, car?: BoardCarId) {
  const q = new URLSearchParams({ livery: shown.livery.id });
  if (car) q.set("car", car);
  return `/console/schools/${shown.school.id}/livery?${q}`;
}

function CarLink({
  shown,
  car,
  wide = false,
}: {
  shown: Shown;
  car: BoardCarId;
  wide?: boolean;
}) {
  const label = BOARD_CARS.find((c) => c.id === car)?.label ?? car;
  return (
    <Link
      to={tabTo(shown, car)}
      className="group flex flex-col overflow-hidden rounded-xl border border-line-soft bg-surface outline-none focus-visible:ring-4 focus-visible:ring-rush/20"
    >
      <CarStillPicture
        job={stillJob(shown.livery, car)}
        alt={`${label} in ${shown.school.name}'s livery`}
      />
      <span
        className={
          wide
            ? "border-t border-line-soft px-3 py-2 text-[13px] text-ink-2"
            : "truncate border-t border-line-soft px-2 py-1 text-[11px] text-ink-3"
        }
      >
        {label}
        {shown.livery.cars[car] ? "" : " (body colour)"}
      </span>
    </Link>
  );
}

function SchoolHead({ shown }: { shown: Shown }) {
  const { school, livery } = shown;
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          to={tabTo(shown)}
          className="truncate font-display text-[17px] font-semibold tracking-tight text-ink hover:underline"
        >
          {school.name}
        </Link>
        <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
          <Badge variant={STATUS_BADGE[livery.status]}>{livery.status}</Badge>
          <span className="truncate">{livery.label}</span>
          <span>
            ·{" "}
            {livery.publishedAt && livery.status === "live"
              ? `live since ${day(livery.publishedAt)}`
              : `uploaded ${day(livery.createdAt)}`}
          </span>
        </span>
      </div>
      <Button size="sm" variant="ghost" asChild>
        <Link to={`/model-town-board/play?livery=${livery.id}`} target="_blank">
          Preview
          <Icon icon={ArrowOutIcon} size={14} />
        </Link>
      </Button>
    </div>
  );
}

/** Every vehicle of each school, a row of eight. */
function EverySchoolsFleet({ list }: { list: Shown[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {list.map((shown) => (
        <li
          key={shown.livery.id}
          className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)]"
        >
          <SchoolHead shown={shown} />
          <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
            {BOARD_CARS.map((c) => (
              <CarLink key={c.id} shown={shown} car={c.id} />
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One vehicle across the schools, side by side. */
function OneCarAcross({ list, car }: { list: Shown[]; car: BoardCarId }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((shown) => (
        <li
          key={shown.livery.id}
          className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)]"
        >
          <SchoolHead shown={shown} />
          <CarLink shown={shown} car={car} wide />
        </li>
      ))}
    </ul>
  );
}

export default function ConsoleLiveries({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  const { car } = loaderData;
  return (
    <>
      <PageHeader
        title="Liveries"
        description="Every school's cars on the board. Compare one vehicle across schools, or see all of a school's. A car opens the school's Livery tab, to turn it round in 3D."
      />
      <CarStillsHost />
      <FilterBar
        params={["q", "status", "car"]}
        search={
          <SearchInput
            label="Search liveries"
            placeholder="Search by school name"
          />
        }
        summary={
          <Streamed
            resolve={loaderData.list}
            fallback={
              <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
            }
            error={null}
          >
            {(read) => plural(read.total, "livery", "liveries")}
          </Streamed>
        }
      >
        <FilterSelect param="car" label="Vehicle" options={CAR_OPTIONS} />
        <FilterSelect param="status" label="Status" options={STATUS_OPTIONS} />
      </FilterBar>
      <Streamed
        resolve={loaderData.list}
        fallback={
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-48 rounded-3xl" />
            ))}
          </div>
        }
      >
        {(read) =>
          read.liveries.length === 0 ? (
            <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
              No livery matches. Clear the filters, or upload one on a school's
              Livery tab.
            </p>
          ) : (
            <>
              {car === "all" ? (
                <EverySchoolsFleet list={read.liveries} />
              ) : (
                <OneCarAcross list={read.liveries} car={car} />
              )}
              <PaginationBar
                page={read.page}
                pageSize={FLEET_PAGE_SIZE}
                totalCount={read.total}
                noun={["livery", "liveries"]}
              />
            </>
          )
        }
      </Streamed>
    </>
  );
}
