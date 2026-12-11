/**
 * What Paystack holds for a school's bank, for staff (owner, 2026-12-10:
 * warn, never block). Paystack cannot check a Kenyan account number, and it
 * holds a new subaccount's first payout until someone presses Verify on its
 * dashboard (no API can), so the console shows Paystack's side next to the
 * school's: `badge` in the bank card, `check` in the approve modal, and
 * `split` (owner, 2026-12-11): the split Paystack holds against the
 * school's deal, with a button to send the deal when they differ. Read
 * from `/api/school-bank-status` as it opens; Paystack not answering is a
 * quiet note, never an error.
 */
import * as React from "react";
import { href, useFetcher } from "react-router";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import type { SchoolBankStatus } from "~/database/billing/paystack-changes";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import type { BankStatusAnswer } from "~/routes/api/school-bank-status";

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

/**
 * The split on the school's live subaccount (Paystack's percentage_charge)
 * against its deal today. Each payment carries the exact cut whatever this
 * says; it is what Paystack's own records and emails show.
 */
export function PaystackSplit({
  schoolId,
  dealPercent,
}: {
  schoolId: string;
  dealPercent: number;
}) {
  const answer = useBankStatus(schoolId, "live");
  const { busy, submit } = useInlineAction(`split:${schoolId}`);
  if (!answer) return <Skeleton className="h-6 w-44 rounded-full" />;
  if (!answer.ok) {
    return <span className="text-[13px] text-ink-3">{answer.message}</span>;
  }
  const held = answer.status.splitPercent;
  if (held === dealPercent) {
    return <Badge variant="green">{held}%, the deal</Badge>;
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge variant="amber">
        {held === null ? "not set" : `${held}%`}, the deal is {dealPercent}%
      </Badge>
      <Button
        type="button"
        size="sm"
        variant="paper"
        isLoading={busy}
        onClick={() => submit({ intent: "sync-split", schoolId })}
      >
        Send the deal to Paystack
      </Button>
    </span>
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

function VerifyLink() {
  return (
    <Button asChild variant="link" size="sm" className="h-auto p-0">
      <a href={PAYSTACK_SUBACCOUNTS} target="_blank" rel="noreferrer">
        Open Paystack's subaccounts
      </a>
    </Button>
  );
}
