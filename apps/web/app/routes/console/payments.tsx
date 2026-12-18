/**
 * `/console/payments`: DriveRush's money. Banks school owners sent, waiting
 * for a check; subaccounts to Verify on Paystack's dashboard (owner,
 * 2026-12-19); this month's and last month's totals; and every payment,
 * searched and filtered in the address (`?pq=&pstatus=&ppage=`).
 */
import { Skeleton, SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import { data, Outlet, useLocation } from "react-router";

import {
  BankRequests,
  PaymentFilters,
  PaymentRows,
  PAYMENTS_SECTION,
  PaymentTotalsGrid,
  SubaccountsToVerify,
} from "~/components/console/payments-panel";
import { PageHeader, Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  getPaymentTotals,
  listBankRequests,
  listPayments,
  listSubaccountsToVerify,
  type PaymentRow,
  PAYMENTS_PAGE_SIZE,
  type PaymentTotals,
} from "~/database/billing/school";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { type CappedCount, countLabel } from "~/lib/list-count";
import { oncePerRequest } from "~/lib/server/once-per-request";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";
import { PaymentFiltersSchema } from "~/schemas/billing";

import type { Route } from "./+types/payments";

export function meta() {
  return [
    { title: "Payments | Console | DriveRush" },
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
  const params = Object.fromEntries(url.searchParams);
  const filters = PaymentFiltersSchema.parse({
    q: params.pq,
    status: params.pstatus,
    page: params.ppage,
  });
  // The banks to check hold the page (the menu's badge reads them in this
  // request already); the totals and the payments stream in behind their
  // places (owner, 2026-12-05).
  const totals = stream(getPaymentTotals(supabase));
  const payments = stream(
    listPayments(supabase, filters).then((read) => ({
      ...read,
      page: Math.min(
        filters.page,
        Math.max(1, Math.ceil(read.total / PAYMENTS_PAGE_SIZE)),
      ),
    })),
  );
  const bankRequests = await oncePerRequest(request, "bank-requests", () =>
    listBankRequests(supabase),
  );
  // Subaccounts Paystack still needs Verified: a few rows, streamed so a
  // slow read never holds the page.
  const toVerify = stream(listSubaccountsToVerify(supabase));
  return data(
    { su: gate.su, bankRequests, toVerify, totals, payments },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

type PaymentsPage = { rows: PaymentRow[]; page: number } & CappedCount;

/** This month and last, as the waiting totals are drawn. */
function standInTotals(): PaymentTotals[] {
  const now = new Date();
  return [0, 1].map((back) => ({
    month: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
      .toISOString()
      .slice(0, 10),
    paid_kes: 120000,
    payments: 100,
    refunded: 0,
    driverush_kes: 60000,
    self_enrol_kes: 2000,
    schools_kes: 50000,
    fees_kes: 3000,
    driverush_fees_kes: 1500,
    school_fees_kes: 1500,
  }));
}

/** A page of payments as the waiting list is drawn: a school's pass each. */
const STAND_IN: PaymentsPage = {
  rows: Array.from({ length: PAYMENTS_PAGE_SIZE }, (_, i) => ({
    id: String(i),
    amount_kes: 1200,
    created_at: "2026-12-01T09:00:00Z",
    settled_at: "2026-12-01T09:00:00Z",
    driverush_share_kes: 300,
    fee_kes: 18,
    payer_email: "learner.name@gmail.com",
    plan_code: "school_pass",
    // A real reference's length: the line wraps as theirs do.
    provider_ref: "dr_00000000000000000000000000000000",
    school_id: String(i),
    school_name: "Some Driving Academy",
    school_share_kes: 900,
    self_enrol_fee_kes: 0,
    status: "succeeded",
    total: PAYMENTS_PAGE_SIZE * 10,
  })),
  capped: false,
  total: PAYMENTS_PAGE_SIZE * 10,
  page: 1,
};

export default function ConsolePayments({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  const known = useSeen<PaymentsPage>("console-payments");
  if ("gated" in loaderData) return null;
  const { bankRequests, toVerify, totals, payments, su } = loaderData;
  const refundTo = su
    ? (r: PaymentRow) => `/console/payments/${r.id}/refund${search}`
    : undefined;
  return (
    <>
      <PageHeader
        title="Payments"
        description="Passes learners paid for, what DriveRush kept and what schools earned."
      />
      <BankRequests requests={bankRequests} />
      <Section title="To verify on Paystack">
        <Streamed
          resolve={toVerify}
          fallback={<Skeleton className="h-16 w-full rounded-3xl" />}
        >
          {(rows) => <SubaccountsToVerify rows={rows} />}
        </Streamed>
      </Section>
      <Section title="Totals">
        <Streamed
          resolve={totals}
          fallback={
            <SkeletonGhost label="Reading the totals">
              <PaymentTotalsGrid totals={standInTotals()} />
            </SkeletonGhost>
          }
        >
          {(read) => <PaymentTotalsGrid totals={read} />}
        </Streamed>
      </Section>
      <Section title="Every payment">
        <div className={PAYMENTS_SECTION}>
          <PaymentFilters
            summary={
              <Streamed
                resolve={payments}
                fallback={
                  known ? (
                    countLabel(known, "payment")
                  ) : (
                    <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
                  )
                }
                error={null}
              >
                {(read) => countLabel(read, "payment")}
              </Streamed>
            }
          />
          <Streamed
            resolve={payments}
            fallback={
              known ? (
                <PaymentRows {...known} refundTo={refundTo} />
              ) : (
                <SkeletonGhost label="Loading payments" className="contents">
                  <PaymentRows {...STAND_IN} />
                </SkeletonGhost>
              )
            }
          >
            {(read) => (
              <>
                <Seen name="console-payments" value={read} />
                <PaymentRows {...read} refundTo={refundTo} />
              </>
            )}
          </Streamed>
        </div>
      </Section>
      <Outlet />
    </>
  );
}
