/**
 * `/console/promos`: every promotion DriveRush runs (owner, 2026-12-03):
 * exclusive liveries (at most 5 live at once, for learners with no running
 * school pass) and ads in places. Search and filters live in the address;
 * each row switches on and off in one tap (the database refuses a sixth
 * live livery, and the toast says so) and opens the promotion's own modal.
 * "New promotion" is a modal route over this list (`promos/new`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import { data, Link, Outlet, useLocation } from "react-router";

import {
  LiveryCapNote,
  PromoFilters,
  PromoList,
  PromoTabs,
} from "~/components/console/promos";
import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { PaginationBar } from "~/components/list/pagination-bar";
import {
  countLivePromos,
  countPromos,
  listAdvertiserOptions,
  listPromos,
  type PromoRow,
  PROMOS_PAGE_SIZE,
} from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { promoAction } from "~/lib/promos/action.server";
import { stream } from "~/lib/stream";
import { PromoFiltersSchema } from "~/schemas/promos";

import type { Route } from "./+types/promos";

export function meta() {
  return [
    { title: "Promotions | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const filters = PromoFiltersSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  // The counts and the advertisers (the filter's choices) hold the page,
  // three quick reads; the rows stream in behind as many as the count says
  // (owner, 2026-12-05).
  const list = stream(listPromos(supabase, filters));
  const [total, live, advertisers] = await Promise.all([
    countPromos(supabase, filters),
    countLivePromos(supabase),
    listAdvertiserOptions(supabase),
  ]);
  return data(
    {
      list,
      total,
      page: Math.min(
        filters.page,
        Math.max(1, Math.ceil(total / PROMOS_PAGE_SIZE)),
      ),
      live,
      advertisers,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

/** A waiting promotion: a live exclusive livery, of usual words. */
const standIn = (i: number): PromoRow =>
  ({
    id: String(i),
    title: "A promotion's title",
    slug: "a-promotion",
    kind: "livery",
    active: true,
    archived_at: null,
    starts_at: "2026-12-01T00:00:00Z",
    ends_at: "2027-01-01T00:00:00Z",
    weight: 1,
    use_school_livery: false,
    advertiser: {
      id: "",
      name: "An advertiser",
      kind: "company",
      school_id: null,
      archived_at: null,
    },
    placements: [
      { slot: "billboard", active: true },
      { slot: "lesson_card", active: true },
    ],
  }) as unknown as PromoRow;

export default function ConsolePromos({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  if ("gated" in loaderData) return null;
  return (
    <>
      <PageHeader
        title="Promotions"
        description="Exclusive liveries for learners without a school pass, and ads in places on the board and in lessons. A row's switch puts it on or off."
        actions={
          <Button asChild variant="rush">
            <Link to={`/console/promos/new${search}`} preventScrollReset>
              <Icon icon={PlusIcon} size={18} />
              New promotion
            </Link>
          </Button>
        }
      >
        <PromoTabs />
      </PageHeader>
      <LiveryCapNote
        liveries={loaderData.live.liveries}
        ads={loaderData.live.ads}
      />
      <PromoFilters
        total={loaderData.total}
        advertisers={loaderData.advertisers}
      />
      <Streamed
        resolve={loaderData.list}
        fallback={
          <SkeletonGhost label="Loading promotions" className="contents">
            <PromoList
              promos={Array.from(
                {
                  length: Math.max(
                    0,
                    Math.min(
                      PROMOS_PAGE_SIZE,
                      loaderData.total -
                        (loaderData.page - 1) * PROMOS_PAGE_SIZE,
                    ),
                  ),
                },
                (_, i) => standIn(i),
              )}
            />
          </SkeletonGhost>
        }
      >
        {(read) => <PromoList promos={read.promos} />}
      </Streamed>
      <PaginationBar
        page={loaderData.page}
        pageSize={PROMOS_PAGE_SIZE}
        totalCount={loaderData.total}
        noun={["promotion", "promotions"]}
      />
      <Outlet />
    </>
  );
}
