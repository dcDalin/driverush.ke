/**
 * `/console/promos/advertisers`: who pays for promotions, a driving school
 * or a company, with the deal's contacts. Archived, never deleted
 * (archiving one switches its promotions off). "New advertiser" and each
 * row are modal routes over this list.
 */
import { data, Link, Outlet, useLocation } from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlusIcon } from "~/components/brand/icons";
import {
  AdvertiserFilters,
  AdvertiserList,
  PromoTabs,
} from "~/components/console/promos";
import { PageHeader } from "~/components/console/shell";
import { PaginationBar } from "~/components/list/pagination-bar";
import { Button } from "~/components/ui/button";
import {
  listAdvertisers,
  listSchoolOptions,
  PROMOS_PAGE_SIZE,
} from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { promoAction } from "~/lib/promos/action.server";
import { AdvertiserFiltersSchema } from "~/schemas/promos";

import type { Route } from "./+types/promos-advertisers";

export function meta() {
  return [
    { title: "Advertisers | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const filters = AdvertiserFiltersSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  const [list, schools] = await Promise.all([
    listAdvertisers(supabase, filters),
    listSchoolOptions(supabase),
  ]);
  return data(
    { ...list, page: Math.min(filters.page, list.pages), schools },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

export default function ConsoleAdvertisers({
  loaderData,
}: Route.ComponentProps) {
  const { search } = useLocation();
  if ("gated" in loaderData) return null;
  return (
    <>
      <PageHeader
        title="Advertisers"
        description="Who pays for a promotion: a driving school or a company. Archiving one switches its promotions off."
        actions={
          <Button asChild variant="rush">
            <Link
              to={`/console/promos/advertisers/new${search}`}
              preventScrollReset
            >
              <Icon icon={PlusIcon} size={18} />
              New advertiser
            </Link>
          </Button>
        }
      >
        <PromoTabs />
      </PageHeader>
      <AdvertiserFilters total={loaderData.total} />
      <AdvertiserList advertisers={loaderData.advertisers} />
      <PaginationBar
        page={loaderData.page}
        pageSize={PROMOS_PAGE_SIZE}
        totalCount={loaderData.total}
        noun={["advertiser", "advertisers"]}
      />
      <Outlet />
    </>
  );
}
