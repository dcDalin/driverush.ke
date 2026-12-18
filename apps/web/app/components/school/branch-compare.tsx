/**
 * "Branches side by side" (owner, 2026-12-03: "branch comparison etc would
 * be of great value"): one row a branch, a column a figure, sorted by the
 * column the owner taps (kept in the address, `?bsort=`; the most first,
 * the name A to Z). Money columns only when the read carries them (the
 * owner, and staff in the console); an admin sees every branch's learning
 * (`school_branch_compare`). Under the table, what each column means.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronDownIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { kes } from "~/components/account/pass-offers";
import { Section } from "~/components/console/shell";
import type { BranchCompareRow } from "~/database/schools/reports";
import {
  BRANCH_SORTS,
  type BranchSort,
  sortBranches,
} from "~/lib/school/branch-sort";
import { useTabParam } from "~/lib/ui/use-tab-param";

type Column = {
  key: BranchSort;
  label: string;
  meaning: string;
  money?: boolean;
  show: (r: BranchCompareRow) => string;
};

const COLUMNS: Column[] = [
  {
    key: "students",
    label: "Students",
    meaning: "current students: paid, until 30 days after their pass ends",
    show: (r) => String(r.students),
  },
  {
    key: "active_week",
    label: "Practised this week",
    meaning: "practised in the last 7 days",
    show: (r) => String(r.active_week),
  },
  {
    key: "avg_readiness",
    label: "Readiness",
    meaning: "how far through the board course they are, on average",
    show: (r) => `${r.avg_readiness}%`,
  },
  {
    key: "theory_score",
    label: "Theory score",
    meaning: "their average theory score",
    show: (r) => (r.theory_score === null ? "–" : `${r.theory_score}%`),
  },
  {
    key: "ready",
    label: "Ready",
    meaning: "ready for the NTSA test (80% readiness or more)",
    show: (r) => String(r.ready),
  },
  {
    key: "passes",
    label: "Passes sold",
    meaning: "passes paid at the branch in the last 30 days",
    show: (r) => String(r.passes),
  },
  {
    key: "earned_kes",
    label: "You earned",
    meaning: "your share of those passes, less Paystack's fee",
    money: true,
    show: (r) => (r.earned_kes === null ? "–" : kes(Math.round(r.earned_kes))),
  },
];

/** The columns this read carries: money only for the owner and staff. */
const columnsFor = (money: boolean) => COLUMNS.filter((c) => money || !c.money);

/** The table's frame, the same loaded or waiting: title, sortable heads, meanings. */
function CompareFrame({
  money,
  many,
  children,
}: {
  money: boolean;
  /** More than one branch: the green "best" line is said. */
  many: boolean;
  children: React.ReactNode;
}) {
  const [sort, setSort] = useTabParam(BRANCH_SORTS, "name", "bsort");
  const columns = columnsFor(money);

  const head = (key: BranchSort, label: string, right = true) => (
    <TableHead
      aria-sort={
        sort === key ? (key === "name" ? "ascending" : "descending") : "none"
      }
      className={right ? "text-right" : undefined}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setSort(key)}
        aria-label={`Sort by ${label.toLowerCase()}`}
        className={cn(
          "-mx-2 h-8 gap-1 px-2 text-[13px] font-semibold",
          sort === key ? "text-ink" : "text-ink-3",
        )}
      >
        {label}
        <Icon
          icon={ChevronDownIcon}
          size={12}
          className={sort === key ? "opacity-100" : "opacity-0"}
        />
      </Button>
    </TableHead>
  );

  return (
    <Section
      title="Branches side by side"
      description="Tap a column to put the best branch first."
    >
      <Table aria-label="Branches side by side">
        <TableHeader>
          <TableRow>
            {head("name", "Branch", false)}
            {columns.map((c) => (
              <React.Fragment key={c.key}>
                {head(c.key, c.label)}
              </React.Fragment>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
      <dl className="m-0 grid gap-x-6 gap-y-1 text-[13px] text-ink-3 sm:grid-cols-2">
        {columns.map((c) => (
          <div key={c.key} className="flex gap-1.5">
            <dt className="font-semibold text-ink-2">{c.label}:</dt>
            <dd className="m-0">{c.meaning}</dd>
          </div>
        ))}
        {many ? (
          <div className="flex gap-1.5">
            <dt className="font-semibold text-kenya-green">Green:</dt>
            <dd className="m-0">the best branch on that figure</dd>
          </div>
        ) : null}
      </dl>
    </Section>
  );
}

const NAME_CELL = "font-semibold whitespace-nowrap";
const FIGURE_CELL = "text-right whitespace-nowrap tabular-nums";

function Closed({ open }: { open: boolean }) {
  return open ? null : (
    <Badge variant="outline" className="ml-2">
      closed
    </Badge>
  );
}

export function BranchCompare({ rows }: { rows: BranchCompareRow[] }) {
  const [sort] = useTabParam(BRANCH_SORTS, "name", "bsort");
  const money = rows.some((r) => r.earned_kes !== null);
  const columns = columnsFor(money);
  const sorted = sortBranches(rows, sort);
  const best = (c: Column) =>
    Math.max(...rows.map((r) => Number(r[c.key] ?? -1)));

  return (
    <CompareFrame money={money} many={rows.length > 1}>
      {sorted.map((r) => (
        <TableRow
          key={r.branch_id}
          // Nobody there yet: quieter, so the busy branches stand out.
          className={
            r.students === 0 && r.passes === 0 ? "text-ink-3" : undefined
          }
        >
          <TableCell className={NAME_CELL}>
            {r.name}
            <Closed open={r.is_active} />
          </TableCell>
          {columns.map((c) => {
            const top =
              rows.length > 1 &&
              Number(r[c.key] ?? -1) > 0 &&
              Number(r[c.key] ?? -1) === best(c);
            return (
              <TableCell
                key={c.key}
                className={cn(
                  FIGURE_CELL,
                  top ? "font-semibold text-kenya-green" : undefined,
                )}
              >
                {c.money ? <Money>{c.show(r)}</Money> : c.show(r)}
              </TableCell>
            );
          })}
        </TableRow>
      ))}
    </CompareFrame>
  );
}

/**
 * The table while its figures stream: the same frame and rows, each figure
 * a bar. The names are drawn when the table is sorted by name (that order is
 * known); sorted by a figure, they are bars too.
 */
export function BranchCompareSkeleton({
  branches,
  money,
}: {
  branches: { id: string; name: string; is_active: boolean }[];
  money: boolean;
}) {
  const [sort] = useTabParam(BRANCH_SORTS, "name", "bsort");
  const columns = columnsFor(money);
  const bar =
    "dr-skeleton rounded-full bg-line box-decoration-clone text-transparent";
  return (
    <CompareFrame money={money} many={branches.length > 1}>
      {branches.map((b) => (
        <TableRow key={b.id} aria-hidden>
          <TableCell className={NAME_CELL}>
            {sort === "name" ? b.name : <span className={bar}>{b.name}</span>}
            <Closed open={b.is_active} />
          </TableCell>
          {columns.map((c) => (
            <TableCell key={c.key} className={FIGURE_CELL}>
              <span className={cn(bar, c.money && "font-money")}>
                {c.money ? "KES 0,000" : "00"}
              </span>
            </TableCell>
          ))}
        </TableRow>
      ))}
    </CompareFrame>
  );
}
