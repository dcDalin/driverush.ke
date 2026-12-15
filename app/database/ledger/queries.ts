/**
 * Reads of the ledger, as the signed-in person: row level security picks
 * the book (DriveRush staff every book, a school's owner their school's,
 * nobody else any). Reads throw. Amounts come back as numbers (KES, cents).
 */
import type { MonthlyRow, TrialBalanceRow } from "~/lib/ledger/reports";

import { PAGE_ROWS, readAllPages } from "../pages";
import { orThrow } from "../result";
import type { TypedSupabaseClient } from "../types";

type Client = TypedSupabaseClient;

export type LedgerBook = { id: string; name: string; school_id: string | null };

/** DriveRush's own book (null until its first entry). */
export async function getPlatformBook(supabase: Client) {
  return orThrow(
    await supabase
      .from("ledger_books")
      .select("id, name, school_id")
      .is("school_id", null)
      .maybeSingle(),
  ) as LedgerBook | null;
}

/** A school's statement book (null until its first sale). */
export async function getSchoolBook(supabase: Client, schoolId: string) {
  return orThrow(
    await supabase
      .from("ledger_books")
      .select("id, name, school_id")
      .eq("school_id", schoolId)
      .maybeSingle(),
  ) as LedgerBook | null;
}

/** Every book the caller may read: DriveRush's first, then schools by name. */
export async function listBooks(supabase: Client): Promise<LedgerBook[]> {
  const rows = orThrow(
    await supabase.from("ledger_books").select("id, name, school_id"),
  );
  return rows.sort((a, b) =>
    a.school_id === null
      ? -1
      : b.school_id === null
        ? 1
        : a.name.localeCompare(b.name),
  );
}

/**
 * What a book's statements will hold, known before they are read: its chart
 * of accounts (the trial balance lists every one) and the day of its first
 * entry (the income statement starts there). Two small reads at once.
 */
export async function getStatementShape(
  supabase: Client,
  bookId: string,
): Promise<{
  accounts: (Pick<TrialBalanceRow, "code" | "name" | "type"> & {
    is_active: boolean;
  })[];
  firstEntry: string | null;
}> {
  const [accounts, first] = await Promise.all([
    supabase
      .from("ledger_accounts")
      .select("code, name, type, is_active")
      .eq("book_id", bookId)
      .order("code")
      .then(orThrow),
    supabase
      .from("journal_entries")
      .select("entry_date")
      .eq("book_id", bookId)
      .order("entry_date")
      .limit(1)
      .maybeSingle()
      .then(orThrow),
  ]);
  return { accounts, firstEntry: first?.entry_date ?? null };
}

const num = (v: unknown) => Number(v ?? 0);

export async function getTrialBalance(
  supabase: Client,
  bookId: string,
  asOf: string,
): Promise<TrialBalanceRow[]> {
  const rows = orThrow(
    await supabase.rpc("ledger_trial_balance", {
      p_book_id: bookId,
      p_as_of: asOf,
    }),
  );
  return rows.map((r) => ({
    ...r,
    debit_kes: num(r.debit_kes),
    credit_kes: num(r.credit_kes),
    balance_kes: num(r.balance_kes),
  }));
}

export async function getMonthly(
  supabase: Client,
  bookId: string,
  from: string,
  to: string,
): Promise<MonthlyRow[]> {
  const rows = orThrow(
    await supabase.rpc("ledger_monthly", {
      p_book_id: bookId,
      p_from: from,
      p_to: to,
    }),
  );
  return rows.map((r) => ({
    ...r,
    debit_kes: num(r.debit_kes),
    credit_kes: num(r.credit_kes),
  }));
}

export type JournalLine = {
  id: string;
  code: string;
  account: string;
  debit_kes: number;
  credit_kes: number;
  payment_id: string | null;
  branch_id: string | null;
};

export type JournalEntry = {
  id: string;
  book_id: string;
  book: string;
  entry_date: string;
  kind:
    | "sale"
    | "recognition"
    | "payout"
    | "refund"
    | "chargeback"
    | "adjustment"
    | "reversal";
  memo: string;
  posted_at: string;
  reverses_entry_id: string | null;
  lines: JournalLine[];
};

export const JOURNAL_PAGE = 50;

/** One page of the general journal, newest first, with each entry's lines. */
export async function listJournal(
  supabase: Client,
  {
    bookId,
    kind,
    from,
    to,
    page = 1,
    pageSize = JOURNAL_PAGE,
  }: {
    bookId?: string;
    kind?: JournalEntry["kind"];
    from?: string;
    to?: string;
    page?: number;
    /** A statement reads a whole month at once. */
    pageSize?: number;
  },
) {
  // One read of at most PAGE_ROWS (the API's max_rows): a bigger page (a
  // month's statement) is read in several, counted on the first only.
  const read = (first: number, last: number, counted: boolean) => {
    let query = supabase
      .from("journal_entries")
      .select(
        "id, book_id, entry_date, kind, memo, posted_at, reverses_entry_id, ledger_books(name), journal_lines(id, debit_kes, credit_kes, payment_id, branch_id, ledger_accounts(code, name))",
        counted ? { count: "exact" } : {},
      )
      .order("entry_date", { ascending: false })
      .order("posted_at", { ascending: false })
      .order("id")
      .range(first, last);
    if (bookId) query = query.eq("book_id", bookId);
    if (kind) query = query.eq("kind", kind);
    if (from) query = query.gte("entry_date", from);
    if (to) query = query.lte("entry_date", to);
    return query;
  };
  const start = (page - 1) * pageSize;
  const end = page * pageSize - 1;
  const firstRead = await read(
    start,
    Math.min(end, start + PAGE_ROWS - 1),
    true,
  );
  if (firstRead.error) throw firstRead.error;
  const data = [...(firstRead.data ?? [])];
  const count = firstRead.count;
  for (
    let at = start + PAGE_ROWS;
    at <= end && data.length === at - start;
    at += PAGE_ROWS
  ) {
    const more = await read(at, Math.min(end, at + PAGE_ROWS - 1), false);
    if (more.error) throw more.error;
    data.push(...(more.data ?? []));
  }
  const entries: JournalEntry[] = data.map((e) => ({
    id: e.id,
    book_id: e.book_id,
    book: e.ledger_books?.name ?? "",
    entry_date: e.entry_date,
    kind: e.kind,
    memo: e.memo,
    posted_at: e.posted_at,
    reverses_entry_id: e.reverses_entry_id,
    lines: (e.journal_lines ?? [])
      .map((l) => ({
        id: l.id,
        code: l.ledger_accounts?.code ?? "",
        account: l.ledger_accounts?.name ?? "",
        debit_kes: num(l.debit_kes),
        credit_kes: num(l.credit_kes),
        payment_id: l.payment_id,
        branch_id: l.branch_id,
      }))
      .sort(
        (a, b) => b.debit_kes - a.debit_kes || a.code.localeCompare(b.code),
      ),
  }));
  return { entries, total: count ?? entries.length };
}

export type AccountLine = {
  entry_id: string;
  entry_date: string;
  kind: JournalEntry["kind"];
  memo: string;
  debit_kes: number;
  credit_kes: number;
  payment_id: string | null;
  branch_id: string | null;
};

/**
 * One account's lines between two dates, oldest first: the order its
 * running balance is added up in (`accountLedger` then shows them newest
 * first).
 */
export async function listAccountLines(
  supabase: Client,
  bookId: string,
  code: string,
  from: string,
  to: string,
): Promise<AccountLine[]> {
  // Every line in the range, in pages (the API answers 1,000 at most):
  // a running balance missing lines would be wrong.
  const rows = await readAllPages((first, last) =>
    supabase
      .from("journal_lines")
      .select(
        "entry_id, debit_kes, credit_kes, payment_id, branch_id, ledger_accounts!inner(code), journal_entries!inner(entry_date, kind, memo, posted_at)",
      )
      .eq("book_id", bookId)
      .eq("ledger_accounts.code", code)
      .gte("journal_entries.entry_date", from)
      .lte("journal_entries.entry_date", to)
      .order("id")
      .range(first, last),
  );
  return rows
    .map((l) => ({
      entry_id: l.entry_id,
      entry_date: l.journal_entries.entry_date,
      posted_at: l.journal_entries.posted_at,
      kind: l.journal_entries.kind,
      memo: l.journal_entries.memo,
      debit_kes: num(l.debit_kes),
      credit_kes: num(l.credit_kes),
      payment_id: l.payment_id,
      branch_id: l.branch_id,
    }))
    .sort(
      (a, b) =>
        a.entry_date.localeCompare(b.entry_date) ||
        a.posted_at.localeCompare(b.posted_at) ||
        a.entry_id.localeCompare(b.entry_id),
    )
    .map(({ posted_at: _posted, ...line }) => line);
}

/**
 * How many lines one account has between two dates: a count only, so its
 * ledger page can hold that many rows while the lines are read.
 */
export async function countAccountLines(
  supabase: Client,
  bookId: string,
  code: string,
  from: string,
  to: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("journal_lines")
    .select(
      "entry_id, ledger_accounts!inner(code), journal_entries!inner(entry_date)",
      {
        count: "exact",
        head: true,
      },
    )
    .eq("book_id", bookId)
    .eq("ledger_accounts.code", code)
    .gte("journal_entries.entry_date", from)
    .lte("journal_entries.entry_date", to);
  if (error) throw error;
  return Math.min(count ?? 0, 5000);
}

export type Settlement = {
  id: string;
  paystack_id: string;
  school_id: string | null;
  school: string | null;
  amount_kes: number;
  fees_kes: number;
  expected_kes: number | null;
  settled_on: string;
  status: string;
  posted: boolean;
};

/**
 * Paystack payouts, newest first (a school's own, or every one for staff):
 * by day, then the latest imported.
 */
export async function listSettlements(
  supabase: Client,
  { schoolId }: { schoolId?: string | null } = {},
): Promise<Settlement[]> {
  let query = supabase
    .from("paystack_settlements")
    .select(
      "id, paystack_id, school_id, amount_kes, fees_kes, expected_kes, settled_on, status, entry_id, schools(name)",
    )
    .order("settled_on", { ascending: false })
    .order("imported_at", { ascending: false })
    .order("paystack_id", { ascending: false })
    .limit(500);
  if (schoolId === null) query = query.is("school_id", null);
  else if (schoolId) query = query.eq("school_id", schoolId);
  const rows = orThrow(await query);
  return rows.map((r) => ({
    id: r.id,
    paystack_id: r.paystack_id,
    school_id: r.school_id,
    school: r.schools?.name ?? null,
    amount_kes: num(r.amount_kes),
    fees_kes: num(r.fees_kes),
    expected_kes: r.expected_kes === null ? null : num(r.expected_kes),
    settled_on: r.settled_on,
    status: r.status,
    posted: Boolean(r.entry_id),
  }));
}

/** How many payouts the list will show (at most its 500): a count only. */
export async function countSettlements(supabase: Client): Promise<number> {
  const { count, error } = await supabase
    .from("paystack_settlements")
    .select("id", { count: "exact", head: true });
  if (error) throw error;
  return Math.min(count ?? 0, 500);
}

export type Period = {
  month: string;
  closed_at: string | null;
  close_reason: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
};

export async function listPeriods(supabase: Client): Promise<Period[]> {
  return orThrow(
    await supabase
      .from("ledger_periods")
      .select("month, closed_at, close_reason, reopened_at, reopen_reason")
      .order("month", { ascending: false }),
  );
}

export type OlderPayoutDue = {
  payee: "school" | "driverush";
  school_id: string | null;
  school: string | null;
  reference: string;
  paid_at: string;
  due_kes: number;
};

/**
 * What an older Paystack business still owes to the books: each share of
 * its payments no recorded payout has paid (staff), newest first.
 */
export async function listOlderPayoutsDue(
  supabase: Client,
): Promise<OlderPayoutDue[]> {
  const rows = orThrow(await supabase.rpc("admin_older_payouts_due"));
  return (rows ?? []).map((r) => ({
    payee: r.payee === "school" ? "school" : "driverush",
    school_id: r.school_id,
    school: r.school,
    reference: r.reference,
    paid_at: r.paid_at,
    due_kes: num(r.due_kes),
  }));
}
