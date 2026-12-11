/**
 * A school's split on Paystack (owner, 2026-12-11): its live subaccount's
 * `percentage_charge` is the school's deal, so Paystack's records and its
 * emails say the agreed percentage. The database says which subaccounts are
 * out of step (`paystack_splits_due`: a bank just gone live, a deal changed
 * or started); each is set on Paystack, then recorded
 * (`record_paystack_split`). Run after a bank goes live, after a deal
 * change (`/split-sync`) and by the daily job.
 *
 * Each checkout still sends DriveRush's cut as an exact
 * `transaction_charge`, which overrides the split: a split not yet in step
 * never moves money the wrong way.
 */
export type SplitDue = {
  school_id: string;
  subaccount_code: string;
  percent: number;
};

export type SplitDeps = {
  /** Paystack: the subaccount's percentage_charge. */
  setSplit: (code: string, percent: number) => Promise<unknown>;
  /** `paystack_splits_due`: one school's, or every school's when null. */
  splitsDue: (schoolId: string | null) => Promise<SplitDue[]>;
  /** `record_paystack_split`: false when the subaccount is no longer live. */
  recordSplit: (due: SplitDue) => Promise<boolean>;
  log: (line: string) => void;
};

export type SplitTally = { set: number; failed: number };

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** A demo school's made-up code: Paystack has never heard of it. */
const isDemo = (code: string) => code.startsWith("ACCT_demo_");

/**
 * Brings the school's split (or every school's) in step with its deal.
 * Paystack refusing one is logged and counted, never thrown: the next run
 * tries again.
 */
export async function syncSplits(
  deps: SplitDeps,
  schoolId: string | null,
): Promise<SplitTally> {
  const tally: SplitTally = { set: 0, failed: 0 };
  for (const due of await deps.splitsDue(schoolId)) {
    try {
      if (!isDemo(due.subaccount_code)) {
        await deps.setSplit(due.subaccount_code, due.percent);
      }
      if (await deps.recordSplit(due)) tally.set += 1;
    } catch (error) {
      tally.failed += 1;
      deps.log(
        `[split] ${due.subaccount_code} to ${due.percent}%: ${messageOf(error)}`,
      );
    }
  }
  return tally;
}
