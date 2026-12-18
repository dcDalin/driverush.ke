/**
 * A school's students ("Add student" is the `students/add` modal route):
 * find anyone added: search by name or email, filter by branch and by where
 * they are (paid now, pass ended, waiting to join, invite expired), a page
 * at a time. Everything is in the address (`?sq=&sbranch=&sstatus=
 * &spage=`), so a reload or a shared link keeps the view. A learner joins by
 * paying the school's pass (owner, 2026-11-30); their progress on this
 * school's pass shows from then on, read-only once it ends.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Link, useLocation } from "react-router";

import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import { SearchInput } from "~/components/list/search-input";
import type { StudentRow } from "~/database/schools/dashboard";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { kenyaDates } from "~/lib/kenya-dates";
import { branchFilterOptions } from "~/lib/school/branches";
import { expiryWords } from "~/lib/school/invites";
import { schoolPath } from "~/lib/school/nav";
import {
  ALL,
  filterStudents,
  MAX_SENDS,
  STUDENT_STATUSES as STATUSES,
  STUDENTS_PAGE_SIZE,
} from "~/lib/school/student-filters";
import { pageFrom, useListParams } from "~/lib/ui/use-list-params";

type Branch = { id: string; name: string; is_active: boolean };

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
  year: "numeric",
});
export function StudentsPanel({
  schoolId,
  students,
  branches,
  assignedBranchIds,
}: {
  schoolId: string;
  students: StudentRow[];
  branches: Branch[];
  /** The viewer's own branches, listed first in the filter. */
  assignedBranchIds: string[];
}) {
  // Every member works in every branch (owner, 2026-11-30).
  const open = branches.filter((b) => b.is_active);
  const { searchParams } = useListParams("spage");
  const filters = {
    q: searchParams.get("sq") ?? "",
    branch: searchParams.get("sbranch") ?? ALL,
    status: searchParams.get("sstatus") ?? ALL,
  };
  const name = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  const matches = filterStudents(students, filters);
  const pages = Math.max(1, Math.ceil(matches.length / STUDENTS_PAGE_SIZE));
  const page = Math.min(pages, pageFrom(searchParams, "spage"));
  const shown = matches.slice(
    (page - 1) * STUDENTS_PAGE_SIZE,
    page * STUDENTS_PAGE_SIZE,
  );

  return (
    <section className="flex flex-col gap-4">
      <h2 className="sr-only">Students</h2>
      {students.length > 0 ? (
        <FilterBar
          params={["sq", "sbranch", "sstatus"]}
          pageKey="spage"
          search={
            <SearchInput
              param="sq"
              pageKey="spage"
              placeholder="Search by name or email"
              delay={200}
            />
          }
          summary={`${matches.length} ${matches.length === 1 ? "student" : "students"}`}
        >
          {branches.length > 1 ? (
            <FilterSelect
              param="sbranch"
              pageKey="spage"
              label="Branch"
              options={branchFilterOptions(branches, assignedBranchIds, ALL)}
            />
          ) : null}
          <FilterSelect
            param="sstatus"
            pageKey="spage"
            label="Which students"
            options={STATUSES}
          />
        </FilterBar>
      ) : null}

      {students.length === 0 ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
          No students yet. Add this week's class by email: each one gets an
          email with a link.
        </p>
      ) : shown.length === 0 ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
          No student matches. Clear the filters to see everyone.
        </p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
            {shown.map((s) => (
              <StudentItem
                key={s.id}
                student={s}
                branchName={name(s.branchId)}
                canMove={open.some((b) => b.id !== s.branchId)}
                schoolId={schoolId}
              />
            ))}
          </ul>
          <PaginationBar
            page={page}
            pageSize={STUDENTS_PAGE_SIZE}
            totalCount={matches.length}
            pageKey="spage"
            noun={["student", "students"]}
          />
        </>
      )}
      {/* Past students (a month after their pass or invite ended) are not
          read here: the Progress tab lists them a page at a time. */}
      <p className="m-0 text-[13px] text-ink-3">
        Students whose pass ended over a month ago are under{" "}
        <Button asChild variant="quiet" className="h-auto p-0 text-[13px]">
          <Link
            to={`${schoolPath(schoolId, "students")}?tab=progress&when=past`}
          >
            Past students
          </Link>
        </Button>
        .
      </p>
    </section>
  );
}

function StudentItem({
  student,
  branchName,
  canMove,
  schoolId,
}: {
  student: StudentRow;
  branchName: string;
  /** Another open branch exists to move them to. */
  canMove: boolean;
  schoolId: string;
}) {
  const { pending, busy, sent, submit } = useInlineAction(
    `student:${student.id}`,
  );
  // Counted at once when "Email again" is tapped; the list confirms it.
  const sentCount = student.sentCount + (sent("resend-student") ? 1 : 0);
  const { search } = useLocation();
  // Each change asks first, in a modal route over this list (filters kept).
  const ask = (verb: "move" | "release" | "withdraw") =>
    `${schoolPath(schoolId, `students/${student.id}/${verb}`)}${search}`;
  const s = student.summary;
  return (
    <li
      className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
      aria-busy={busy || undefined}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="truncate font-semibold">
          {student.name ?? student.email}
        </p>
        <p className="truncate text-[13px] text-ink-3">
          {student.name ? `${student.email} · ` : ""}
          {branchName}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          {student.status === "active" && student.passEndsAt && (
            <Badge variant="green">
              Paid until {DATE.format(new Date(student.passEndsAt))}
            </Badge>
          )}
          {student.status === "pending" && student.inviteExpired ? (
            <Badge variant="outline">Invite expired</Badge>
          ) : student.status === "pending" ? (
            <Badge variant="amber">Waiting for them</Badge>
          ) : null}
          {student.status === "pending" ? (
            <span className="text-ink-3">
              Sent {sentCount} of {MAX_SENDS} times, last{" "}
              {sent("resend-student")
                ? "now"
                : DATE.format(new Date(student.lastSentAt))}
            </span>
          ) : null}
          {student.status === "pending" && !sent("resend-student") ? (
            <span className="text-ink-3">
              {expiryWords({
                status: student.inviteExpired ? "expired" : "waiting",
                expires_at: student.expiresAt,
              })}
            </span>
          ) : null}
          {student.status === "ended" && (
            <Badge variant="outline">
              Pass ended
              {student.passEndsAt
                ? ` ${DATE.format(new Date(student.passEndsAt))}`
                : ""}{" "}
              (view only)
            </Badge>
          )}
          {student.status !== "pending" && student.lastPractisedAt && (
            <span className="text-ink-3">
              Last practised {DATE.format(new Date(student.lastPractisedAt))}
            </span>
          )}
          {s && (
            <span>
              {s.levels} levels · {s.signsMastered} signs · {s.streakDays}-day
              streak
              {s.testDate ? ` · test ${DATE.format(new Date(s.testDate))}` : ""}
              {s.testResult === "passed"
                ? " (passed)"
                : s.testResult === "failed"
                  ? " (not passed)"
                  : ""}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {canMove && (
          <Button asChild size="sm" variant="paper">
            <Link to={ask("move")} preventScrollReset>
              Move
            </Link>
          </Button>
        )}
        {student.status !== "pending" && (
          <Button asChild size="sm" variant="ghost">
            <Link to={ask("release")} preventScrollReset>
              Release
            </Link>
          </Button>
        )}
        {student.status === "pending" && (
          <Button
            type="button"
            size="sm"
            variant={student.inviteExpired ? "rush" : "paper"}
            disabled={busy || student.sentCount >= MAX_SENDS}
            isLoading={pending === "resend-student"}
            title={
              student.sentCount >= MAX_SENDS
                ? "Sent 5 times: withdraw it, then add them again"
                : undefined
            }
            onClick={() =>
              submit({ intent: "resend-student", linkId: student.id })
            }
          >
            {student.inviteExpired ? "Send again" : "Email again"}
          </Button>
        )}
        {student.status === "pending" && (
          <Button asChild size="sm" variant="ghost">
            <Link to={ask("withdraw")} preventScrollReset>
              Withdraw
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}
