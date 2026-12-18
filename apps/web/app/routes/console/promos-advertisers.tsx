/**
 * `/console/promos/advertisers`: who pays for promotions, a driving school
 * or a company, with the deal's contacts. Archived, never deleted
 * (archiving one switches its promotions off). "New advertiser" and each
 * row are modal routes over this list.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import { data, Link, Outlet, useLocation } from "react-router";

import {
  AdvertiserFilters,
  AdvertiserList,
  PromoTabs,
} from "~/components/console/promos";
import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { PaginationBar } from "~/components/list/pagination-bar";
import {
  type AdvertiserRow,
  countAdvertisers,
  listAdvertisers,
  listSchoolOptions,
  PROMOS_PAGE_SIZE,
} from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { promoAction } from "~/lib/promos/action.server";
import { stream } from "~/lib/stream";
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
  // How many match and the schools (for the new advertiser form) hold the
  // page; the advertisers stream in behind that many rows (owner,
  // 2026-12-05).
  const list = stream(listAdvertisers(supabase, filters));
  const [total, schools] = await Promise.all([
    countAdvertisers(supabase, filters),
    listSchoolOptions(supabase),
  ]);
  return data(
    {
      list,
      total,
      page: Math.min(
        filters.page,
        Math.max(1, Math.ceil(total / PROMOS_PAGE_SIZE)),
      ),
      schools,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

/** A waiting advertiser: a company with its contact, of usual words. */
const standIn = (i: number): AdvertiserRow =>
  ({
    id: String(i),
    name: "An advertiser",
    kind: "company",
    archived_at: null,
    school: null,
    contact_name: "A contact's name",
    contact_email: "contact.name@gmail.com",
    promos: [{ count: 1 }],
  }) as unknown as AdvertiserRow;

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
      <Streamed
        resolve={loaderData.list}
        fallback={
          <SkeletonGhost label="Loading advertisers" className="contents">
            <AdvertiserList
              advertisers={Array.from(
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
        {(read) => <AdvertiserList advertisers={read.advertisers} />}
      </Streamed>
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
