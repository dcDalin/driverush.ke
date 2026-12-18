/**
 * `/console/finance/journal`: the general journal, newest first, each entry
 * with its debit and credit lines. Filtered in the address (`?book=`,
 * `?kind=`, `?from=`, `?to=`, `?page=`). su posts an adjusting entry
 * (`journal/adjust`) or reverses one (`journal/:entryId/reverse`), each a
 * modal route over this list.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import { data, Link, Outlet, useLocation } from "react-router";

import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  BookPicker,
  CsvButton,
  journalCsv,
  JournalList,
  KIND_LABEL,
} from "~/components/ledger/ledger-views";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import {
  JOURNAL_PAGE,
  type JournalEntry,
  listJournal,
} from "~/database/ledger/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { dayParam } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import { plural } from "~/lib/progress/format";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/finance-journal";

const KINDS = Object.keys(KIND_LABEL) as JournalEntry["kind"][];

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const f = await financeContext(context, url, consoleGateOf(router));
  const { headers, supabase } = f.context;
  if (!f.gate.ok) return data(GATED, { headers });
  const kindParam = url.searchParams.get("kind");
  const kind = KINDS.find((k) => k === kindParam);
  const from = dayParam(url.searchParams.get("from"), "");
  const to = dayParam(url.searchParams.get("to"), "");
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const allBooks = url.searchParams.get("book") === "all";
  // The book picker and filters hold the page; the entries stream in
  // behind a page of them (owner, 2026-12-05).
  const journal = stream(
    listJournal(supabase, {
      bookId: allBooks ? undefined : f.book?.id,
      kind,
      from: from || undefined,
      to: to || undefined,
      page,
    }),
  );
  return data(
    {
      su: f.gate.su,
      books: f.books,
      bookId: f.book?.id ?? null,
      allBooks,
      page,
      journal,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

type JournalPage = Awaited<ReturnType<typeof listJournal>>;

/**
 * An entry as a waiting one is drawn: most are a night's earnings (two
 * lines), some a sale (three or four), so they alternate two and three.
 */
const standInEntry = (i: number): JournalEntry => ({
  id: String(i),
  book_id: "",
  book: "DriveRush",
  entry_date: "2026-12-01",
  kind: "sale",
  memo: "A pass sold through a school",
  posted_at: "2026-12-01T09:00:00Z",
  reverses_entry_id: null,
  lines: (i % 2 ? ["1010", "4010", "5020"] : ["2010", "4010"]).map(
    (code, j) => ({
      id: `${i}-${j}`,
      code,
      account: "An account in the books",
      debit_kes: j % 2 ? 0 : 600,
      credit_kes: j % 2 ? 600 : 0,
      payment_id: null,
      branch_id: null,
    }),
  ),
});

export default function FinanceJournal({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  const known = useSeen<JournalPage>("finance-journal");
  if ("gated" in loaderData) return null;
  const { su, books, page, allBooks, journal } = loaderData;
  const reverseTo = su
    ? (e: JournalEntry) =>
        e.kind === "reversal"
          ? null
          : `/console/finance/journal/${e.id}/reverse${search}`
    : undefined;
  const csvOf = (entries: JournalEntry[]) => {
    const csv = journalCsv(entries);
    return (
      <CsvButton
        name="driverush-journal.csv"
        header={csv.header}
        rows={csv.rows}
      />
    );
  };
  const listOf = (read: JournalPage, reverse = reverseTo) => (
    <>
      <JournalList
        entries={read.entries}
        showBook={allBooks}
        reverseTo={reverse}
      />
      <PaginationBar
        page={page}
        pageSize={JOURNAL_PAGE}
        totalCount={read.total}
        noun={["entry", "entries"]}
      />
    </>
  );
  return (
    <Section
      title="Journal"
      description="Every entry balances: its debits equal its credits. A mistake is put right by reversing it, never by changing it."
      actions={
        <div className="flex flex-wrap gap-2">
          <Streamed resolve={journal} fallback={csvOf([])} error={null}>
            {(read) => csvOf(read.entries)}
          </Streamed>
          {su ? (
            <Button asChild size="sm" variant="rush">
              <Link
                to={`/console/finance/journal/adjust${search}`}
                preventScrollReset
              >
                Adjusting entry
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      <FilterBar
        params={["book", "kind", "from", "to"]}
        summary={
          <Streamed
            resolve={journal}
            fallback={
              known ? (
                plural(known.total, "entry", "entries")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(read) => plural(read.total, "entry", "entries")}
          </Streamed>
        }
      >
        <BookPicker books={books} all />
        <FilterSelect
          param="kind"
          label="Kind"
          options={[
            { value: "all", label: "Every kind" },
            ...KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] })),
          ]}
        />
      </FilterBar>
      <Streamed
        resolve={journal}
        fallback={
          known ? (
            listOf(known)
          ) : (
            <SkeletonGhost label="Loading the journal" className="contents">
              {listOf(
                {
                  entries: Array.from({ length: JOURNAL_PAGE }, (_, i) =>
                    standInEntry(i),
                  ),
                  total: JOURNAL_PAGE * 10,
                } as JournalPage,
                undefined,
              )}
            </SkeletonGhost>
          )
        }
      >
        {(read) => (
          <>
            <Seen name="finance-journal" value={read} />
            {listOf(read)}
          </>
        )}
      </Streamed>
      <Outlet />
    </Section>
  );
}
