/**
 * `/console/promos`: every promotion DriveRush runs (owner, 2026-12-03):
 * exclusive liveries (at most 5 live at once, for learners with no running
 * school pass) and ads in places. Search and filters live in the address;
 * each row switches on and off in one tap (the database refuses a sixth
 * live livery, and the toast says so) and opens the promotion's own modal.
 * "New promotion" is a modal route over this list (`promos/new`).
 */
import { data, Link, Outlet, useLocation } from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlusIcon } from "~/components/brand/icons";
import {
  LiveryCapNote,
  PromoFilters,
  PromoList,
  PromoTabs,
} from "~/components/console/promos";
import { PageHeader } from "~/components/console/shell";
import { PaginationBar } from "~/components/list/pagination-bar";
import { Button } from "~/components/ui/button";
import {
  countLivePromos,
  listAdvertiserOptions,
  listPromos,
  PROMOS_PAGE_SIZE,
} from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { promoAction } from "~/lib/promos/action.server";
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
  const [list, live, advertisers] = await Promise.all([
    listPromos(supabase, filters),
    countLivePromos(supabase),
    listAdvertiserOptions(supabase),
  ]);
  return data(
    { ...list, page: Math.min(filters.page, list.pages), live, advertisers },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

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
      <PromoList promos={loaderData.promos} />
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
