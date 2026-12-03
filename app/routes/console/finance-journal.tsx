/**
 * `/console/finance/journal`: the general journal, newest first, each entry
 * with its debit and credit lines. Filtered in the address (`?book=`,
 * `?kind=`, `?from=`, `?to=`, `?page=`). su posts an adjusting entry
 * (`journal/adjust`) or reverses one (`journal/:entryId/reverse`), each a
 * modal route over this list.
 */
import { data, Link, Outlet, useLocation } from "react-router";

import { Section } from "~/components/console/shell";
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
import { Button } from "~/components/ui/button";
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
  const journal = await listJournal(supabase, {
    bookId: allBooks ? undefined : f.book?.id,
    kind,
    from: from || undefined,
    to: to || undefined,
    page,
  });
  return data(
    {
      su: f.gate.su,
      books: f.books,
      bookId: f.book?.id ?? null,
      allBooks,
      page,
      ...journal,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function FinanceJournal({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  if ("gated" in loaderData) return null;
  const { su, books, entries, total, page, allBooks } = loaderData;
  const csv = journalCsv(entries);
  return (
    <Section
      title="Journal"
      description="Every entry balances: its debits equal its credits. A mistake is put right by reversing it, never by changing it."
      actions={
        <div className="flex flex-wrap gap-2">
          <CsvButton
            name="driverush-journal.csv"
            header={csv.header}
            rows={csv.rows}
          />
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
        summary={`${total} ${total === 1 ? "entry" : "entries"}`}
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
      <JournalList
        entries={entries}
        showBook={allBooks}
        reverseTo={
          su
            ? (e) =>
                e.kind === "reversal"
                  ? null
                  : `/console/finance/journal/${e.id}/reverse${search}`
            : undefined
        }
      />
      <PaginationBar
        page={page}
        pageSize={JOURNAL_PAGE}
        totalCount={total}
        noun={["entry", "entries"]}
      />
      <Outlet />
    </Section>
  );
}
