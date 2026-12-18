/**
 * `/console`: the console's first page. In order: what is waiting for
 * someone (banks to check, schools still being set up), the numbers with a
 * link into the page that owns each, how learners are converting (the last
 * 30 days, linking to Growth), this month's money, and the newest schools. It adds nothing of its own; every figure opens the page behind it.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  ImageIcon,
  LearnerIcon,
  PlusIcon,
  SchoolIcon,
  StarIcon,
  WalletIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Button } from "@workspace/ui/components/ui/button";
import { SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import * as React from "react";
import { Await, data, Link } from "react-router";

import {
  BankRequests,
  PaymentTotalsGrid,
} from "~/components/console/payments-panel";
import { SchoolList } from "~/components/console/school-list";
import { PageHeader, Section, StatTile } from "~/components/console/shell";
import {
  getPaymentTotals,
  listBankRequests,
  listSubaccountsToVerify,
} from "~/database/billing/school";
import { getConversion } from "~/database/console/growth";
import { getLearningMetrics } from "~/database/console/learners";
import {
  countConsoleSchools,
  listConsoleSchools,
  type SchoolFilters,
} from "~/database/console/queries";
import { countLivePromos } from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { sayPercent } from "~/lib/console/growth";
import { LIVERY_CAP } from "~/lib/promos/types";
import { oncePerRequest } from "~/lib/server/once-per-request";

import type { Route } from "./+types/overview";

const ANY: SchoolFilters = {
  search: "",
  status: "any",
  livery: "any",
  sponsoring: "any",
  page: 1,
};
const LATEST = 5;

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const [counts, newest, bankRequests, totals, promos, toVerify] =
    await Promise.all([
      countConsoleSchools(supabase),
      listConsoleSchools(supabase, ANY),
      oncePerRequest(request, "bank-requests", () =>
        listBankRequests(supabase),
      ),
      getPaymentTotals(supabase),
      countLivePromos(supabase),
      // Subaccounts to Verify on Paystack (owner, 2026-12-19): only a count
      // in the banks tile, so a failed read leaves it out.
      listSubaccountsToVerify(supabase)
        .then((rows) => rows.length)
        .catch(() => null),
    ]);
  return data(
    {
      // Learning this week, streamed (the page draws first).
      learning: getLearningMetrics(supabase, 7),
      // Sign-up to paid over 30 days, streamed (owner, 2026-12-03).
      converting: getConversion(supabase, 30),
      schools: { ...counts, latest: newest.schools.slice(0, LATEST) },
      bankRequests,
      toVerify,
      promos,
      // Newest month first; the overview shows only this month.
      thisMonth: totals.slice(0, 1),
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

export default function ConsoleOverview({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  const { schools, bankRequests, toVerify, thisMonth, promos } = loaderData;
  const calm = bankRequests.length === 0 && schools.setup === 0;
  return (
    <>
      <PageHeader
        title="Overview"
        description="What needs you first, then how DriveRush is doing."
        actions={
          <Button asChild variant="rush">
            <Link to="/console/schools/new">
              <Icon icon={PlusIcon} size={18} />
              New school
            </Link>
          </Button>
        }
      />

      <Section title="Needs you">
        {calm ? (
          <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
            Nothing is waiting. No bank to check, no school left in set-up.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <BankRequests requests={bankRequests} />
            {schools.setup > 0 ? (
              <Alert>
                <AlertBody>
                  <AlertTitle>
                    {schools.setup}{" "}
                    {plural(schools.setup, "school is", "schools are")} still
                    being set up
                  </AlertTitle>
                  <AlertDescription>
                    Hidden from everyone until you hand{" "}
                    {plural(schools.setup, "it", "them")} over to{" "}
                    {plural(schools.setup, "its owner", "their owners")}.{" "}
                    <Link
                      to="/console/schools?status=setup"
                      className="font-semibold underline underline-offset-2"
                    >
                      Open the list
                    </Link>
                  </AlertDescription>
                </AlertBody>
              </Alert>
            ) : null}
          </div>
        )}
      </Section>

      <Section title="At a glance">
        <div className="grid grid-cols-2 gap-3 *:last:odd:col-span-2 sm:gap-4 lg:grid-cols-5 lg:*:last:odd:col-span-1">
          <StatTile
            label="Schools"
            icon={SchoolIcon}
            value={schools.total}
            note={`${schools.active} active`}
            to="/console/schools"
          />
          <StatTile
            label="Setting up"
            icon={SchoolIcon}
            value={schools.setup}
            note="Not handed over yet"
            tone={schools.setup > 0 ? "warn" : "neutral"}
            to="/console/schools?status=setup"
          />
          <StatTile
            label="Sponsoring"
            icon={StarIcon}
            value={schools.sponsoring}
            note="Cars on the board"
            to="/console/schools?sponsoring=yes"
          />
          <StatTile
            label="Banks to check"
            icon={WalletIcon}
            value={bankRequests.length}
            note={
              toVerify
                ? `Sent by owners; ${toVerify} to verify on Paystack`
                : "Sent by owners"
            }
            tone={bankRequests.length > 0 || toVerify ? "warn" : "neutral"}
            to="/console/payments"
          />
          <StatTile
            label="Promotions live"
            icon={ImageIcon}
            value={promos.liveries + promos.ads}
            note={`${promos.liveries} of ${LIVERY_CAP} liveries, ${promos.ads} ${plural(promos.ads, "ad", "ads")}`}
            to="/console/promos?status=live"
          />
        </div>
      </Section>

      <Section
        title="Learners this week"
        actions={
          <Link
            to="/console/insights"
            prefetch="intent"
            className="text-[13px] font-semibold text-rush underline-offset-2 hover:underline"
          >
            Insights
          </Link>
        }
      >
        <React.Suspense
          fallback={
            <SkeletonGroup label="Reading learners">
              <LearnerTiles active={HELD} signups={HELD} ready={HELD} />
            </SkeletonGroup>
          }
        >
          <Await
            resolve={loaderData.learning}
            errorElement={
              <p className="m-0 text-[14px] text-ink-3">
                Did not load. Reload to try again.
              </p>
            }
          >
            {(m) => (
              <LearnerTiles
                active={m.activity.week}
                signups={m.growth.signups}
                ready={m.outcomes.ready_now}
              />
            )}
          </Await>
        </React.Suspense>
      </Section>

      <Section
        title="Converting"
        description="The last 30 days: new learners, and how many of them bought a pass."
        actions={<MoreLink to="/console/growth">Growth</MoreLink>}
      >
        <React.Suspense
          fallback={
            <SkeletonGroup label="Reading conversion">
              <ConvertingTiles signups={HELD} paid={HELD} converted={HELD} />
            </SkeletonGroup>
          }
        >
          <Await
            resolve={loaderData.converting}
            errorElement={
              <p className="m-0 text-[14px] text-ink-3">
                Did not load. Reload to try again.
              </p>
            }
          >
            {(c) => (
              <ConvertingTiles
                signups={c.funnel.signups}
                paid={c.funnel.paid}
                converted={sayPercent(c.funnel.paid, c.funnel.signups)}
              />
            )}
          </Await>
        </React.Suspense>
      </Section>

      <Section
        title="Money this month"
        actions={<MoreLink to="/console/payments">All payments</MoreLink>}
      >
        {thisMonth.length > 0 ? (
          <PaymentTotalsGrid totals={thisMonth} />
        ) : (
          <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
            No pass has been paid for yet.
          </p>
        )}
      </Section>

      <Section
        title="Newest schools"
        actions={<MoreLink to="/console/schools">All schools</MoreLink>}
      >
        <SchoolList schools={schools.latest} />
      </Section>
    </>
  );
}

function MoreLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="quiet-rush" size="sm" className="px-0">
      <Link to={to} prefetch="intent">
        {children}
        <Icon icon={ArrowRightIcon} size={14} />
      </Link>
    </Button>
  );
}

/** A figure's place while it streams: its own height (1em of the tile's type). */
const HELD = (
  <span className="dr-skeleton block h-[1em] w-16 rounded-lg bg-line" />
);

/** "Learners this week": the same tiles waiting (`HELD`) and loaded. */
function LearnerTiles({
  active,
  signups,
  ready,
}: {
  active: React.ReactNode;
  signups: React.ReactNode;
  ready: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      <StatTile
        label="Active learners"
        icon={LearnerIcon}
        value={active}
        note="practised in the last 7 days"
        to="/console/learners?activity=active"
      />
      <StatTile
        label="Sign-ups"
        icon={LearnerIcon}
        value={signups}
        note="in the last 7 days"
        to="/console/learners?sort=joined"
      />
      <StatTile
        label="Ready for the test"
        icon={StarIcon}
        value={ready}
        note="80% readiness or more"
        to="/console/insights"
      />
    </div>
  );
}

/** "Converting": the same tiles waiting (`HELD`) and loaded. */
function ConvertingTiles({
  signups,
  paid,
  converted,
}: {
  signups: React.ReactNode;
  paid: React.ReactNode;
  converted: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 *:last:odd:col-span-2 sm:gap-4 lg:grid-cols-3 lg:*:last:odd:col-span-1">
      <StatTile
        label="New learners"
        icon={LearnerIcon}
        value={signups}
        note="made an account"
        to="/console/growth"
      />
      <StatTile
        label="Paid"
        icon={WalletIcon}
        value={paid}
        note="of them bought a pass"
        to="/console/growth"
      />
      <StatTile
        label="Converted"
        icon={StarIcon}
        value={converted}
        note="new learners who paid"
        to="/console/growth"
      />
    </div>
  );
}
