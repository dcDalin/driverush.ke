/**
 * What Paystack holds for a school's bank, for staff (owner, 2026-12-10:
 * warn, never block). Paystack cannot check a Kenyan account number, and it
 * holds a new subaccount's first payout until someone presses Verify on its
 * dashboard (no API can), so the console shows Paystack's side next to the
 * school's: `badge` in the bank card and `check` in the approve modal,
 * read from `/api/school-bank-status` as it opens (Paystack not answering
 * is a quiet note, never an error); and `PaystackSubaccounts` (owner,
 * 2026-12-11): every subaccount made for the school, from DriveRush's own
 * record (`/api/school-subaccounts`), each one's split and state against
 * what it should be, kept in step by the payments function.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import * as React from "react";
import { href, useFetcher } from "react-router";

import type { SchoolBankStatus } from "~/database/billing/paystack-changes";
import type { SchoolSubaccount } from "~/database/billing/school";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { momentSaid } from "~/lib/payments/deal";
import type { BankStatusAnswer } from "~/routes/api/school-bank-status";
import type { SubaccountsAnswer } from "~/routes/api/school-subaccounts";

/** Where a subaccount is verified (Paystack's dashboard, signed in). */
const PAYSTACK_SUBACCOUNTS = "https://dashboard.paystack.com/#/subaccounts";

function useBankStatus(schoolId: string, which: "live" | "pending") {
  const fetcher = useFetcher<BankStatusAnswer>({
    key: `bank-status:${schoolId}:${which}`,
  });
  const { load } = fetcher;
  React.useEffect(() => {
    const query = new URLSearchParams({ schoolId, which });
    void load(`${href("/api/school-bank-status")}?${query}`);
  }, [load, schoolId, which]);
  return fetcher.data ?? null;
}

/** "Verified at Paystack", or not yet (with where to do it). */
export function PaystackBankBadge({
  schoolId,
  which,
}: {
  schoolId: string;
  which: "live" | "pending";
}) {
  const answer = useBankStatus(schoolId, which);
  if (!answer) return <Skeleton className="h-6 w-44 rounded-full" />;
  if (!answer.ok) {
    return <span className="text-[13px] text-ink-3">{answer.message}</span>;
  }
  return answer.status.isVerified ? (
    <Badge variant="green">verified at Paystack</Badge>
  ) : (
    <span className="flex flex-wrap items-center gap-2">
      <Badge variant="amber">not verified at Paystack yet</Badge>
      <VerifyLink />
    </span>
  );
}

const ROLE_SAID: Record<string, string> = {
  live: "live bank",
  pending: "waiting for the check",
  retired: "replaced",
};

/** In step: Paystack held what DriveRush says at the last check. */
function inStep(row: SchoolSubaccount) {
  if (row.checked_at === null || row.last_error) return false;
  if (row.active !== row.want_active) return false;
  return !row.want_active || row.split_percent === row.percent;
}

/**
 * Every Paystack subaccount made for the school, newest bank first, as
 * DriveRush last saw it at Paystack. The payments function keeps each one
 * as the database says (woken by each change, and every quarter hour);
 * "Check Paystack now" runs it at once. Paystack's own list shows the
 * school's share, so a 40% deal reads 60% there.
 */
export function PaystackSubaccounts({ schoolId }: { schoolId: string }) {
  const fetcher = useFetcher<SubaccountsAnswer>({
    key: `subaccounts:${schoolId}`,
  });
  const { load } = fetcher;
  const sync = useInlineAction(`split:${schoolId}`);
  React.useEffect(() => {
    if (sync.busy) return;
    const query = new URLSearchParams({ schoolId });
    void load(`${href("/api/school-subaccounts")}?${query}`);
  }, [load, schoolId, sync.busy]);
  const answer = fetcher.data;
  if (!answer) return <Skeleton className="h-16 w-full rounded-2xl" />;
  if (!answer.ok) {
    return <span className="text-[13px] text-ink-3">{answer.message}</span>;
  }
  if (answer.rows.length === 0) {
    return (
      <p className="m-0 text-[13px] text-ink-3">
        No subaccount yet: one is made when a bank is sent.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {answer.rows.map((row) => (
          <li
            key={row.code}
            className="rounded-2xl border-2 border-line bg-surface p-3 text-[13px]"
            data-testid="subaccount-row"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold">{row.code}</span>
              <Badge variant={row.role === "retired" ? "outline" : "ink"}>
                {ROLE_SAID[row.role] ?? row.role}
              </Badge>
              {inStep(row) ? (
                <Badge variant="green">in step</Badge>
              ) : row.checked_at === null ? (
                <Badge variant="amber">not checked yet</Badge>
              ) : (
                <Badge variant="amber">being put right</Badge>
              )}
              {row.want_active && row.is_verified === false ? (
                <Badge variant="amber">not verified at Paystack</Badge>
              ) : null}
            </div>
            <p className="m-0 mt-1 text-ink-2">
              {row.want_active
                ? `DriveRush ${row.percent}%, the school ${100 - row.percent}% (Paystack lists ${100 - row.percent}%).`
                : "Switched off: it takes no payments."}{" "}
              {row.checked_at
                ? `At the last check Paystack had ${row.split_percent === null ? "no split" : `${row.split_percent}%`}, ${row.active ? "on" : "off"}, ${momentSaid(row.checked_at)}.`
                : null}
            </p>
            {row.last_error ? (
              <p className="m-0 mt-1 text-[12px] text-ink-3">
                Paystack said: {row.last_error}. It is tried again within a
                quarter hour.
              </p>
            ) : null}
            {row.fixed_at && row.fixed.length > 0 ? (
              <p className="m-0 mt-1 text-[12px] text-ink-3">
                Put right {momentSaid(row.fixed_at)}: {row.fixed.join(", ")}.
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        size="sm"
        variant="paper"
        className="self-start"
        isLoading={sync.busy}
        onClick={() => sync.submit({ intent: "sync-split", schoolId })}
      >
        Check Paystack now
      </Button>
    </div>
  );
}

/**
 * The approve modal's check: what Paystack holds, then the two things to do
 * before approving. Approve stays open whatever this says.
 */
export function PaystackBankCheck({ schoolId }: { schoolId: string }) {
  const answer = useBankStatus(schoolId, "pending");
  return (
    <div className="flex flex-col gap-3 text-[14px]">
      <section className="rounded-2xl border-2 border-line bg-surface p-4">
        <h3 className="m-0 mb-2 text-xs font-semibold text-ink-3">
          What Paystack has
        </h3>
        {!answer ? (
          <div className="flex flex-col gap-2" aria-label="Asking Paystack">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        ) : answer.ok ? (
          <Facts status={answer.status} />
        ) : (
          <p className="m-0 text-ink-3">
            {answer.message} You can still approve after your call.
          </p>
        )}
      </section>
      <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-ink-2">
        <li>
          Call the school and check the bank, the account number and its name
          against their bank letter.
        </li>
        <li>
          {answer?.ok && answer.status.isVerified ? (
            <span className="flex flex-wrap items-center gap-2">
              Verified on Paystack
              <Badge variant="green">done</Badge>
            </span>
          ) : (
            <span>
              Verify it on Paystack's dashboard too: Paystack holds the first
              payout until someone does. <VerifyLink />
            </span>
          )}
        </li>
      </ol>
    </div>
  );
}

function Facts({ status }: { status: SchoolBankStatus }) {
  return (
    <dl className="m-0 grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
      <dt className="text-ink-3">Bank</dt>
      <dd className="m-0 font-semibold">{status.bankName ?? "Not given"}</dd>
      <dt className="text-ink-3">Account</dt>
      <dd className="m-0 font-money">
        {status.accountLast4 ? `••${status.accountLast4}` : "Not given"}
      </dd>
      <dt className="text-ink-3">Name at the bank</dt>
      <dd className="m-0">
        {status.accountName ?? "Paystack can't look this up in Kenya"}
      </dd>
      {status.active ? null : (
        <>
          <dt className="text-ink-3">State</dt>
          <dd className="m-0">
            <Badge variant="outline">switched off</Badge>
          </dd>
        </>
      )}
    </dl>
  );
}

/** "Open Paystack's subaccounts", where Verify is pressed (a new tab). */
export function VerifyLink() {
  return (
    <Button asChild variant="link" size="sm" className="h-auto p-0">
      <a href={PAYSTACK_SUBACCOUNTS} target="_blank" rel="noreferrer">
        Open Paystack's subaccounts
      </a>
    </Button>
  );
}
