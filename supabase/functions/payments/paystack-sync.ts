/**
 * The schools' subaccounts on Paystack, kept as DriveRush says they are
 * (owner, 2026-12-11; the SQL side is
 * supabase/schemas/billing/functions/paystack_sync.sql). DriveRush is the
 * source of truth: the database says what each subaccount should be
 * (`paystack_expected`); this puts Paystack in step, using its whole
 * subaccount API (create is in changes.ts; list, fetch and update here):
 *
 *   - the school's live and waiting banks on, at the school's deal
 *     (`percentage_charge`, DriveRush's percentage), under the school's
 *     name, with its owner's contact and our ids in the metadata Paystack's
 *     dashboard shows; every other subaccount switched off (Paystack has no
 *     delete);
 *   - only what differs is sent, and Paystack's answer is read back: what
 *     is recorded is what Paystack holds, never what was sent;
 *   - the whole set of details goes with every update, so an edit made by
 *     hand on Paystack's dashboard is put right too.
 *
 * Run after each change that Paystack shows (the database wakes the
 * function: task `paystack`), by the change routes themselves, and by the
 * quarter-hour sweep (task `reconcile`), which lists every subaccount on
 * the integration and records any that carries a DriveRush school's id but
 * is unknown here (it is then switched off). A subaccount with no DriveRush
 * school in its metadata is never touched.
 *
 * Each checkout still sends DriveRush's cut as an exact
 * `transaction_charge`, which overrides the split: a split not yet in step
 * never moves money the wrong way.
 */
import {
  schoolIdOf,
  type SubaccountDetails,
  type SubaccountState,
} from "../_shared/paystack/client.ts";

/** One subaccount as the database says it should be, and as last seen. */
export type ExpectedRow = {
  code: string;
  school_id: string;
  /** live, pending (waiting for DriveRush's check) or retired. */
  role: string;
  want_active: boolean;
  percent: number;
  business_name: string;
  contact_email: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  school_code: string | null;
  split_percent: number | null;
  active: boolean | null;
  is_verified: boolean | null;
  applied_hash: string | null;
  checked_at: string | null;
  made_at: string;
};

/** What Paystack answered for one subaccount (or why it did not). */
export type StateRecord = {
  code: string;
  percent: number | null;
  active: boolean | null;
  /** Null: not asked this time (the list does not say), so kept. */
  verified: boolean | null;
  appliedHash: string | null;
  fixed: string[];
  error: string | null;
};

export type SyncDeps = {
  paystack: {
    fetch: (code: string) => Promise<SubaccountState>;
    update: (
      code: string,
      details: SubaccountDetails,
    ) => Promise<SubaccountState>;
    list: () => Promise<SubaccountState[]>;
  };
  db: {
    /** `paystack_expected`: one school's, or every school's when null. */
    expected: (schoolId: string | null) => Promise<ExpectedRow[]>;
    /** `record_paystack_state`. */
    record: (state: StateRecord) => Promise<void>;
    /** `record_school_subaccount` as `found`: true when it was new. */
    adopt: (schoolId: string, code: string) => Promise<boolean>;
    /** `paystack_sync_requested`: the schools marked, with their mark. */
    requested: () => Promise<{ school_id: string; requested_at: string }[]>;
    /** `paystack_sync_done`: clears the mark unless marked again since. */
    done: (schoolId: string, requestedAt: string) => Promise<void>;
  };
  now: () => number;
  log: (line: string) => void;
};

export type SyncTally = {
  /** Subaccounts looked at. */
  checked: number;
  /** Subaccounts Paystack held otherwise, put right. */
  fixed: number;
  /** Subaccounts Paystack refused or did not answer for (tried again later). */
  failed: number;
  /** Subaccounts found on Paystack carrying a school's id, now recorded. */
  found: number;
};

const empty = (): SyncTally => ({ checked: 0, fixed: 0, failed: 0, found: 0 });

/** What every school subaccount says it is for. */
export const SUBACCOUNT_DESCRIPTION = "DriveRush school pass payouts";

/**
 * A made-up code (the demo seed's, the local stand-ins'): Paystack has
 * never heard of it, so it is recorded as in step without a call.
 */
export const isMadeUp = (code: string) => /^ACCT_(demo|local)_/.test(code);

/**
 * A subaccount just made is recorded before its bank is (changes.ts): one
 * younger than this that is not yet a school's bank is left alone by the
 * background runs, which could otherwise switch it off between the two.
 */
export const RETIRE_GRACE_MS = 10 * 60 * 1000;

/** Everything DriveRush says a subaccount is, from the database's row. */
export function detailsOf(
  row: Pick<
    ExpectedRow,
    | "school_id"
    | "role"
    | "want_active"
    | "percent"
    | "business_name"
    | "contact_email"
    | "contact_name"
    | "contact_phone"
    | "school_code"
  >,
): SubaccountDetails {
  return {
    businessName: row.business_name,
    description: SUBACCOUNT_DESCRIPTION,
    contactEmail: row.contact_email,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    percent: row.percent,
    active: row.want_active,
    metadata: {
      schoolId: row.school_id,
      school: row.business_name,
      schoolCode: row.school_code,
      role: row.role,
    },
  };
}

/** A digest of the details (their key order is fixed by `detailsOf`). */
export async function digestOf(details: SubaccountDetails): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(details));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** What Paystack holds that DriveRush does not say: the split and on/off. */
export function differences(
  details: SubaccountDetails,
  state: SubaccountState,
): string[] {
  const out: string[] = [];
  if (details.active && state.percentage_charge !== details.percent) {
    out.push(
      `split ${state.percentage_charge ?? "none"}% to ${details.percent}%`,
    );
  }
  const on = state.active !== false;
  if (on !== details.active) {
    out.push(details.active ? "switched on" : "switched off");
  }
  return out;
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

type RowOptions = {
  /** Leave a young subaccount that is no school's bank yet (background runs). */
  grace: boolean;
  /** What the sweep's list said of it, saving a fetch. */
  listed?: SubaccountState;
};

type RowResult = "in-step" | "fixed" | "failed" | "skipped";

/** Puts one subaccount as DriveRush says, and records what Paystack holds. */
async function syncRow(
  deps: SyncDeps,
  row: ExpectedRow,
  options: RowOptions,
): Promise<RowResult> {
  const details = detailsOf(row);
  const hash = await digestOf(details);
  if (isMadeUp(row.code)) {
    await deps.db.record({
      code: row.code,
      percent: details.active ? details.percent : row.split_percent,
      active: details.active,
      verified: null,
      appliedHash: hash,
      fixed: [],
      error: null,
    });
    return "in-step";
  }
  if (
    options.grace &&
    !row.want_active &&
    row.active !== false &&
    Date.parse(row.made_at) > deps.now() - RETIRE_GRACE_MS
  ) {
    return "skipped";
  }
  try {
    let state = options.listed ?? (await deps.paystack.fetch(row.code));
    // The list does not say whether someone verified it on Paystack's
    // dashboard: a bank in use not yet known verified is fetched.
    if (
      options.listed &&
      row.want_active &&
      row.is_verified !== true &&
      typeof state.is_verified !== "boolean"
    ) {
      state = await deps.paystack.fetch(row.code);
    }
    const fixed = differences(details, state);
    if (row.applied_hash !== null && row.applied_hash !== hash) {
      fixed.push("details");
    }
    if (fixed.length > 0 || row.applied_hash !== hash) {
      let after = await deps.paystack.update(row.code, details);
      if (
        after.percentage_charge === null ||
        after.percentage_charge === undefined ||
        after.active === null ||
        after.active === undefined
      ) {
        after = await deps.paystack.fetch(row.code);
      }
      const left = differences(details, after);
      if (left.length > 0) {
        throw new Error(`Paystack kept ${left.join(", ")}`);
      }
      state = after;
    }
    await deps.db.record({
      code: row.code,
      percent: state.percentage_charge ?? null,
      active: state.active !== false,
      verified:
        typeof state.is_verified === "boolean" ? state.is_verified : null,
      appliedHash: hash,
      fixed,
      error: null,
    });
    return fixed.length > 0 ? "fixed" : "in-step";
  } catch (error) {
    deps.log(`[paystack-sync] ${row.code}: ${messageOf(error)}`);
    await deps.db
      .record({
        code: row.code,
        percent: null,
        active: null,
        verified: null,
        appliedHash: null,
        fixed: [],
        error: messageOf(error),
      })
      .catch((recordError: unknown) =>
        deps.log(
          `[paystack-sync] ${row.code}: not recorded: ${messageOf(recordError)}`,
        ),
      );
    return "failed";
  }
}

async function syncRows(
  deps: SyncDeps,
  rows: ExpectedRow[],
  options: {
    grace: boolean;
    listed?: Map<string, SubaccountState>;
    /** Filled with the schools of the subaccounts that failed. */
    failedSchools?: Set<string>;
  },
): Promise<SyncTally> {
  const tally = empty();
  for (const row of rows) {
    const listed = options.listed?.get(row.code);
    const result = await syncRow(deps, row, {
      grace: options.grace,
      ...(listed ? { listed } : {}),
    });
    if (result === "skipped") continue;
    tally.checked += 1;
    if (result === "fixed") tally.fixed += 1;
    if (result === "failed") {
      tally.failed += 1;
      options.failedSchools?.add(row.school_id);
    }
  }
  return tally;
}

/**
 * One school's subaccounts put in step now: after a change (changes.ts),
 * with no grace (the change knows which subaccount it just made and let
 * go), or for a marked school (grace). Paystack refusing one is logged,
 * recorded and counted, never thrown: the sweep tries again.
 */
export async function syncSchool(
  deps: SyncDeps,
  schoolId: string,
  options: { grace: boolean } = { grace: false },
): Promise<SyncTally> {
  try {
    return await syncRows(deps, await deps.db.expected(schoolId), options);
  } catch (error) {
    deps.log(`[paystack-sync] school ${schoolId}: ${messageOf(error)}`);
    return { ...empty(), failed: 1 };
  }
}

/** Clears the marks of the schools whose every subaccount is in step. */
async function clearMarks(
  deps: SyncDeps,
  marks: { school_id: string; requested_at: string }[],
  failedSchools: Set<string>,
) {
  for (const mark of marks) {
    if (failedSchools.has(mark.school_id)) continue;
    try {
      await deps.db.done(mark.school_id, mark.requested_at);
    } catch (error) {
      deps.log(`[paystack-sync] mark ${mark.school_id}: ${messageOf(error)}`);
    }
  }
}

/** Task `paystack`: the schools the database marked, each put in step. */
export async function syncMarked(
  deps: SyncDeps,
): Promise<SyncTally & { schools: number }> {
  const marks = await deps.db.requested();
  const tally = { ...empty(), schools: marks.length };
  const failedSchools = new Set<string>();
  for (const mark of marks) {
    const one = await syncSchool(deps, mark.school_id, { grace: true });
    tally.checked += one.checked;
    tally.fixed += one.fixed;
    tally.failed += one.failed;
    if (one.failed > 0) failedSchools.add(mark.school_id);
  }
  await clearMarks(deps, marks, failedSchools);
  return tally;
}

/**
 * The quarter-hour sweep: Paystack's whole list against the database.
 * Every known subaccount is put in step (from the list, fetching only to
 * learn whether a bank in use is verified); one carrying a DriveRush
 * school's id but unknown here is recorded (and so switched off); the marks
 * of schools now in step are cleared. Paystack's list failing falls back to
 * one fetch per subaccount.
 */
export async function sweep(deps: SyncDeps): Promise<SyncTally> {
  const marks = await deps.db.requested();
  let listed: Map<string, SubaccountState> | undefined;
  try {
    const all = await deps.paystack.list();
    listed = new Map(all.map((s) => [s.subaccount_code, s]));
  } catch (error) {
    deps.log(`[paystack-sync] list: ${messageOf(error)}`);
  }
  let rows = await deps.db.expected(null);
  let found = 0;
  if (listed) {
    const known = new Set(rows.map((r) => r.code));
    for (const state of listed.values()) {
      if (known.has(state.subaccount_code)) continue;
      const schoolId = schoolIdOf(state.metadata);
      if (!schoolId) continue;
      try {
        if (await deps.db.adopt(schoolId, state.subaccount_code)) found += 1;
      } catch (error) {
        deps.log(
          `[paystack-sync] ${state.subaccount_code}: not recorded: ${messageOf(error)}`,
        );
      }
    }
    if (found > 0) rows = await deps.db.expected(null);
  }
  // A school with a subaccount that failed keeps its mark for the next run.
  const failedSchools = new Set<string>();
  const tally = await syncRows(deps, rows, {
    grace: true,
    failedSchools,
    ...(listed ? { listed } : {}),
  });
  tally.found = found;
  await clearMarks(deps, marks, failedSchools);
  return tally;
}
