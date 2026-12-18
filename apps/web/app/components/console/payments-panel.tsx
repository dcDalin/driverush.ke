/**
 * DriveRush's money in the console (owner, 2026-11-26): banks owners sent,
 * waiting for a check; this month's and last month's totals; and every
 * payment, searched and filtered in the address of `/console/payments`
 * (`?pq=&pstatus=&ppage=`). The overview reuses the banks and the totals.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { FitNumber } from "@workspace/ui/components/ui/fit-number";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Money } from "@workspace/ui/components/ui/money";
import type * as React from "react";
import { Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { VerifyLink } from "~/components/console/paystack-bank-state";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import { SearchInput } from "~/components/list/search-input";
import {
  type BankRequest,
  type PaymentRow,
  PAYMENTS_PAGE_SIZE,
  type PaymentTotals,
  type SubaccountToVerify,
} from "~/database/billing/school";
import { kenyaDates } from "~/lib/kenya-dates";

const DAY = kenyaDates({
  timeZone: "Africa/Nairobi",
  day: "numeric",
  month: "short",
});
const MONTH = kenyaDates({
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

/** Banks owners sent, at the top of the console until someone checks them. */
export function BankRequests({ requests }: { requests: BankRequest[] }) {
  if (requests.length === 0) return null;
  return (
    <Alert>
      <AlertBody>
        <AlertTitle>
          {requests.length === 1
            ? "1 bank waiting for a check"
            : `${requests.length} banks waiting for a check`}
        </AlertTitle>
        <AlertDescription>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {requests.map((r) => (
              <li key={r.school_id} className="flex flex-wrap gap-x-1">
                <Link
                  to={`/console/schools/${r.school_id}/payments`}
                  className="font-semibold underline underline-offset-2"
                >
                  {r.school_name}
                </Link>
                <Parts
                  parts={[
                    r.pending_bank_label,
                    r.pending_account_name ?? "",
                    `sent ${DAY.format(new Date(r.requested_at))}`,
                  ]}
                  first={false}
                />
              </li>
            ))}
          </ul>
        </AlertDescription>
      </AlertBody>
    </Alert>
  );
}

/**
 * Subaccounts Paystack still needs someone to Verify on its dashboard
 * (owner, 2026-12-19): a new bank's first payout waits for it and no API
 * can press it, so they are listed here, live banks first, instead of a
 * visit to each school. A row leaves once a sync finds it verified.
 */
export function SubaccountsToVerify({ rows }: { rows: SubaccountToVerify[] }) {
  return (
    <div className="flex flex-col gap-3" data-testid="to-verify">
      <p className="m-0 text-[14px] leading-relaxed text-ink-3">
        Paystack holds a new bank's first payout until someone presses Verify on
        its dashboard; no API can. When you have, Bring Paystack in step on the
        school's Payments tab (or wait for the next sync) and it leaves this
        list. <VerifyLink />
      </p>
      {rows.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-3">Nothing to verify.</p>
      ) : (
        <ItemGroup className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]">
          {rows.map((r, i) => (
            <Item
              key={r.code}
              asChild
              className={
                i > 0
                  ? "rounded-none border-t border-line-soft"
                  : "rounded-none"
              }
            >
              <Link to={`/console/schools/${r.school_id}/payments`}>
                <ItemContent>
                  <ItemTitle className="flex flex-wrap items-center gap-2">
                    {r.school_name}
                    {r.role === "live" ? (
                      <Badge variant="green">live</Badge>
                    ) : (
                      <Badge variant="outline">waiting</Badge>
                    )}
                  </ItemTitle>
                  <ItemDescription className="flex flex-wrap gap-x-1">
                    <Parts
                      parts={[
                        r.bank_label,
                        `made ${DAY.format(new Date(r.made_at))}`,
                        r.checked_at
                          ? `last checked ${DAY.format(new Date(r.checked_at))}`
                          : "not checked yet",
                      ]}
                    />
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Icon icon={ChevronRightIcon} size={16} />
                </ItemActions>
              </Link>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  );
}

function Total({
  label,
  value,
  note,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
      <span className="text-[13px] text-ink-3">{label}</span>
      <FitNumber className="font-display leading-tight font-semibold tracking-tight tabular-nums [--fit-max:22px] sm:[--fit-max:26px]">
        {value}
      </FitNumber>
      {note ? <span className="text-[13px] text-ink-3">{note}</span> : null}
    </div>
  );
}

/** A sum of shillings and cents, without float dust (63.499999…). */
const cents = (n: number) => Math.round(n * 100) / 100;

export function PaymentTotalsGrid({ totals }: { totals: PaymentTotals[] }) {
  return (
    <div className="flex flex-col gap-3">
      {totals.map((t) => (
        <section key={t.month} className="flex flex-col gap-2">
          <h3 className="m-0 text-[13px] font-semibold text-ink-2">
            {MONTH.format(new Date(t.month))}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <Total
              label="Learners paid"
              value={<Money>{kes(Number(t.paid_kes))}</Money>}
              note={`${t.payments} ${Number(t.payments) === 1 ? "pass" : "passes"}${Number(t.refunded) ? `, ${t.refunded} refunded` : ""}`}
            />
            <Total
              label="DriveRush kept"
              value={<Money>{kes(Number(t.driverush_kes))}</Money>}
              note={
                <>
                  <Money>
                    {kes(
                      cents(
                        Number(t.driverush_kes) - Number(t.driverush_fees_kes),
                      ),
                    )}
                  </Money>{" "}
                  to its bank after Paystack's fees
                </>
              }
            />
            {/* Learners who joined a school by themselves (owner,
                2026-12-05): inside what DriveRush kept. */}
            <Total
              label="Self-enrolment fees"
              value={<Money>{kes(Number(t.self_enrol_kes))}</Money>}
              note="in what DriveRush kept"
            />
            <Total
              label="Schools earned"
              value={<Money>{kes(Number(t.schools_kes))}</Money>}
              note={
                <>
                  <Money>
                    {kes(
                      cents(Number(t.schools_kes) - Number(t.school_fees_kes)),
                    )}
                  </Money>{" "}
                  to their banks after Paystack's fees
                </>
              }
            />
            {/* To the cent (owner, 2026-12-15): Paystack's fee on a KES 10
                pass is KES 0.15, and the books must match its payouts. */}
            <Total
              label="Paystack fees"
              value={<Money>{kes(Number(t.fees_kes))}</Money>}
              note={
                <>
                  DriveRush <Money>{kes(Number(t.driverush_fees_kes))}</Money>,
                  schools <Money>{kes(Number(t.school_fees_kes))}</Money>
                </>
              }
            />
          </div>
        </section>
      ))}
      <p className="m-0 text-[13px] text-ink-3">
        Paystack keeps its fee before it pays each bank: DriveRush's on its own
        passes, the school's on a school pass, out of the school's share. A
        learner who joins a school by themselves pays a self-enrolment fee on
        top; DriveRush leaves a few shillings of it with the school for
        Paystack's fee on it.
      </p>
    </div>
  );
}

const STATUS_OPTIONS = [
  { value: "all", label: "Any status" },
  { value: "succeeded", label: "Paid" },
  { value: "pending", label: "Started, not paid" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
] as const;

const STATUS_BADGE = {
  succeeded: "green",
  pending: "outline",
  failed: "default",
  refunded: "amber",
} as const;

const PLAN_LABEL: Record<string, string> = {
  learner_pass: "Own pass, 1 month",
  learner_pass_3m: "Own pass, 3 months",
  school_pass: "Through a school",
  learner_extension: "30 more days (retired)",
};

/**
 * The payments' search and status filter, with how many match (`summary`,
 * which a streaming page fills in when it knows).
 */
export function PaymentFilters({ summary }: { summary: React.ReactNode }) {
  return (
    <FilterBar
      params={["pq", "pstatus"]}
      pageKey="ppage"
      search={
        <SearchInput
          param="pq"
          pageKey="ppage"
          placeholder="Search by email, school or reference"
        />
      }
      summary={summary}
    >
      <FilterSelect
        param="pstatus"
        pageKey="ppage"
        label="Payment status"
        options={STATUS_OPTIONS}
      />
    </FilterBar>
  );
}

/** The list's section: its filters, then its rows (`PaymentRows`). */
export const PAYMENTS_SECTION = "flex flex-col gap-3";

/** One page of payments and the pages. */
export function PaymentRows({
  rows,
  total,
  page,
  refundTo,
}: {
  rows: PaymentRow[];
  total: number;
  page: number;
  /** su: where "Refund" opens for one of DriveRush's own passes. */
  refundTo?: (row: PaymentRow) => string;
}) {
  if (rows.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
        No payment matches.
      </p>
    );
  }
  return (
    <>
      <ItemGroup className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]">
        {rows.map((r, i) => (
          <Item
            key={r.id}
            asChild={Boolean(r.school_id)}
            className={
              i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
            }
          >
            {r.school_id ? (
              <Link to={`/console/schools/${r.school_id}/payments`}>
                <PaymentRowContent row={r} />
              </Link>
            ) : (
              <div>
                <PaymentRowContent row={r} />
                {refundTo && r.status === "succeeded" ? (
                  <ItemActions>
                    <Button asChild size="sm" variant="ghost">
                      <Link to={refundTo(r)} preventScrollReset>
                        Refund
                      </Link>
                    </Button>
                  </ItemActions>
                ) : null}
              </div>
            )}
          </Item>
        ))}
      </ItemGroup>
      <PaginationBar
        page={page}
        pageSize={PAYMENTS_PAGE_SIZE}
        totalCount={total}
        pageKey="ppage"
        noun={["payment", "payments"]}
      />
    </>
  );
}

/** Parts of a line, each wrapping whole on a phone, never mid-phrase. */
function Parts({
  parts,
  first = true,
}: {
  parts: React.ReactNode[];
  first?: boolean;
}) {
  return parts.filter(Boolean).map((part, i) => (
    <span key={i} className="max-w-full truncate">
      {i > 0 || !first ? "· " : ""}
      {part}
    </span>
  ));
}

function PaymentRowContent({ row }: { row: PaymentRow }) {
  return (
    <>
      <ItemContent>
        <ItemTitle className="flex flex-wrap items-center gap-2">
          <Money>{kes(row.amount_kes)}</Money>
          <Badge variant={STATUS_BADGE[row.status]}>
            {STATUS_OPTIONS.find((o) => o.value === row.status)?.label ??
              row.status}
          </Badge>
          <span className="font-normal text-ink-3">
            {PLAN_LABEL[row.plan_code] ?? row.plan_code}
          </span>
          {row.self_enrol_fee_kes > 0 ? (
            <Badge variant="outline">
              Self-enrolment <Money>{kes(row.self_enrol_fee_kes)}</Money>
            </Badge>
          ) : null}
        </ItemTitle>
        <ItemDescription className="flex flex-wrap gap-x-1">
          <Parts
            parts={[
              DAY.format(new Date(row.settled_at ?? row.created_at)),
              row.payer_email ?? "Deleted account",
              row.school_name ?? "",
              row.school_name ? (
                <>
                  school <Money>{kes(row.school_share_kes)}</Money>
                  {row.fee_kes ? (
                    <>
                      {" "}
                      (
                      <Money>
                        {kes(row.school_share_kes - Number(row.fee_kes))}
                      </Money>{" "}
                      to its bank)
                    </>
                  ) : null}
                </>
              ) : (
                ""
              ),
              row.school_name ? (
                <>
                  DriveRush <Money>{kes(row.driverush_share_kes)}</Money>
                </>
              ) : (
                ""
              ),
              // Paystack's fee to the cent (owner, 2026-12-15): a KES 10
              // pass costs KES 0.15, never "KES 0".
              row.fee_kes ? (
                <>
                  Paystack fee <Money>{kes(Number(row.fee_kes))}</Money>
                </>
              ) : (
                ""
              ),
            ]}
          />
          <span className="max-w-full truncate">
            · <span className="font-mono">{row.provider_ref}</span>
          </span>
        </ItemDescription>
      </ItemContent>
      {row.school_id ? (
        <ItemActions>
          <Icon icon={ChevronRightIcon} size={18} className="text-ink-3" />
        </ItemActions>
      ) : null}
    </>
  );
}
