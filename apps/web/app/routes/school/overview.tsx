/**
 * `/school/:schoolId`: the dashboard's first page. In order:
 *
 *   Get your school ready  (owner, until it is done) DriveRush hands a
 *                          school over with its name and its cars; the owner
 *                          gives it a logo, a profile and a first branch
 *                          (then it is public), a bank and its first
 *                          students. Each step opens the modal that does it.
 *   Needs you              invites that ran out; for an admin, no branch yet
 *   At a glance            the numbers, each linking into its list
 *   New students           12 weeks of joining and ending (owner, 2026-12-03)
 *   Passes sold and earned (owner) 6 months of money
 *   Newest students        (both once there are students, or the list is done)
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  LearnerIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
  WalletIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/ui/alert-dialog";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import * as React from "react";
import { Await, data, Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { TopOfClass } from "~/components/leaderboard/top-of-class";
import { ClassThisWeek } from "~/components/school/class-overview";
import { NewStudents, PassesEarned } from "~/components/school/school-trends";
import type { Earnings } from "~/database/billing/school";
import { getLeaderboard } from "~/database/leaderboards/queries";
import { schoolReadiness } from "~/database/schools/readiness";
import {
  getEnrolmentWeeks,
  getRevenueMonths,
} from "~/database/schools/reports";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { schoolAction } from "~/lib/school/action.server";
import { classShape } from "~/lib/school/class-shape";
import { INVITE_DAYS } from "~/lib/school/invites";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/overview";

/**
 * The two trends, streamed (the frame has the rest): new students a week,
 * and the owner's money by month (`null` for an admin: money is the
 * owner's). Never awaited, so the page draws at once.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  const weeks = getEnrolmentWeeks(supabase, params.schoolId);
  const revenue = getRevenueMonths(supabase, params.schoolId);
  // Read by the page's <Await>, which says when they fail. The frame may
  // never draw the page (someone not in the school, the money for an
  // admin): a refused read must not go unhandled, which stops the server.
  for (const read of [weeks, revenue]) read.catch(() => undefined);
  // The school's own board this week, its first five: streamed with the
  // page instead of asked for once it has run.
  const top = stream(
    getLeaderboard(supabase, {
      board: "all",
      period: "week",
      schoolId: params.schoolId,
      limit: 5,
    }),
  );
  return data({ weeks, revenue, top }, { headers });
}

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

const LATEST = 5;
const link = "font-semibold underline underline-offset-2";

function Need({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Alert>
      <AlertBody>
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{children}</AlertDescription>
      </AlertBody>
    </Alert>
  );
}

function ReadyStep({
  done,
  label,
  detail,
  to,
  action,
  waiting = false,
  check,
}: {
  done: boolean;
  label: string;
  detail: React.ReactNode;
  to: string;
  action: string;
  /** It needs an earlier step first: no button yet. */
  waiting?: boolean;
  /** Done by DriveRush before the hand-over: a button to check it. */
  check?: string;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
      <span
        className={
          done
            ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-kenya-green text-kenya-green-foreground"
            : "flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-ink-3"
        }
      >
        <Icon icon={done ? CheckIcon : MinusIcon} size={14} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[13px] text-ink-3">{detail}</span>
      </span>
      {waiting || (done && !check) ? null : (
        <Button asChild size="sm" variant={done ? "ghost" : "paper"}>
          <Link to={to} preventScrollReset>
            {done ? check : action}
            <Icon icon={ChevronRightIcon} size={14} />
          </Link>
        </Button>
      )}
    </li>
  );
}

/** This month's share, drawn once the streamed earnings arrive. */
function EarnedThisMonth({
  rows,
  to,
}: {
  rows: Promise<Earnings>;
  to: string;
}) {
  const tile = (value: React.ReactNode, note: React.ReactNode) => (
    <StatTile
      label="Earned this month"
      icon={WalletIcon}
      value={value}
      note={note}
      to={to}
    />
  );
  return (
    <React.Suspense
      fallback={tile(
        // The figure's own height (1em of the tile's type) and a typical
        // note, so the tile does not change size when it lands.
        <span className="dr-skeleton block h-[1em] w-24 rounded-lg bg-line" />,
        <span className="dr-skeleton rounded-full bg-line box-decoration-clone text-transparent">
          00 learners paid through you
        </span>,
      )}
    >
      <Await
        resolve={rows}
        errorElement={tile("?", "Did not load. Reload to try again")}
      >
        {(loaded) => {
          const earned = loaded.totals.thisMonth;
          // To the cent, after DriveRush's and Paystack's fees (owner,
          // 2026-12-15): what reaches the bank, never a rounded figure.
          return tile(
            <Money>{kes(earned.kes)}</Money>,
            `${earned.learners} ${earned.learners === 1 ? "learner" : "learners"} paid through you, after fees`,
          );
        }}
      </Await>
    </React.Suspense>
  );
}

export default function SchoolOverview({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const to = (page = "") => schoolPath(d.school.id, page);
  const active = d.students.filter((s) => s.status === "active");
  const waiting = d.students.filter(
    (s) => s.status === "pending" && !s.inviteExpired,
  ).length;
  const expired = d.students.filter((s) => s.inviteExpired).length;
  const ended = d.students.filter((s) => s.status === "ended").length;
  const bankWaiting = Boolean(d.passInfo?.pending_bank_label);
  // Everyone who runs the school works in every branch (owner, 2026-11-30).
  const openBranches = d.branches.filter((b) => b.is_active);
  const noBranch = openBranches.length === 0;
  // The owner's own list covers the branch and the bank; "Needs you" keeps
  // what is left for them, and everything for an admin.
  const ready = schoolReadiness({
    logo: d.profile?.logo,
    tagline: d.profile?.tagline,
    about: d.profile?.about,
    openBranches: d.branches.filter((b) => b.is_active).length,
  });
  const bankDone = Boolean(d.passInfo?.ready) || bankWaiting;
  // Students come once the school takes payments (owner, 2026-12-11): a
  // bank DriveRush approved, and the deal in force accepted by the owner.
  const takesPayments = Boolean(d.passInfo?.ready);
  const canAddStudents = !noBranch && Boolean(d.passInfo?.takes_students);
  // What DriveRush set up before the owner took the school over: said so,
  // with a way to check it (owner, 2026-11-28: schools get set up for them).
  const ownerSince = d.team.find((m) => m.role === "owner")?.created_at;
  const before = (at: string | null | undefined) =>
    Boolean(at && ownerSince && at <= ownerSince);
  const byUs = {
    profile: before(d.profile?.updated_at),
    branches: d.branches.filter((b) => before(b.created_at)).length,
  };
  const steps = [
    ready.logo,
    ready.profile,
    ready.branch,
    bankDone,
    d.students.length > 0,
  ];
  const stepsDone = steps.filter(Boolean).length;
  const gettingReady = d.canManage && stepsDone < steps.length;
  const adminNoBranch = !d.canManage && noBranch;
  const calm = !adminNoBranch && expired === 0;
  const latest = [...d.students]
    .sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""))
    .slice(0, LATEST);
  const branchName = (id: string) =>
    d.branches.find((b) => b.id === id)?.name ?? "";

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {d.school.name}
            <Badge variant={d.role === "owner" ? "ink" : "outline"}>
              {d.role}
            </Badge>
            {d.school.status !== "active" && (
              <Badge variant="amber">{d.school.status}</Badge>
            )}
          </span>
        }
        description="What needs you first, then how your students are doing."
        actions={
          canAddStudents ? (
            <Button asChild variant="rush">
              <Link to={`${to("students/add")}?tab=manage`}>
                <Icon icon={PlusIcon} size={18} />
                Add student
              </Link>
            </Button>
          ) : null
        }
      />

      {gettingReady ? (
        <Section
          title={
            <span className="flex flex-wrap items-center gap-2">
              Get your school ready
              <Badge variant="outline">
                {stepsDone} of {steps.length}
              </Badge>
            </span>
          }
          description={
            ready.ready
              ? "Your school is on DriveRush. Finish the rest to take payments and follow your students."
              : "Your school is not on DriveRush's site or its board yet. It goes on once it has a logo, a profile and an open branch."
          }
        >
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
            <ReadyStep
              done={ready.logo}
              label="Upload your logo"
              detail={
                ready.logo
                  ? byUs.profile
                    ? "Added by DriveRush. Check it is the right one."
                    : "Uploaded."
                  : "Shown beside your name, and on your cars' credits."
              }
              to={
                ready.logo && byUs.profile
                  ? to("profile")
                  : to("profile/logo/logo")
              }
              action="Upload"
              check={byUs.profile ? "Check it" : undefined}
            />
            <ReadyStep
              done={ready.profile}
              label="Describe your school"
              detail={
                ready.profile
                  ? byUs.profile
                    ? "Written by DriveRush with you. Check it reads right."
                    : "Filled in."
                  : "A tagline, what you teach and how to reach you."
              }
              to={to("profile/edit")}
              action="Write it"
              check={byUs.profile ? "Check it" : undefined}
            />
            <ReadyStep
              done={ready.branch}
              label="Add your first branch"
              detail={
                ready.branch
                  ? byUs.branches
                    ? `DriveRush added ${byUs.branches === 1 ? "1 branch" : `${byUs.branches} branches`}. Check the names and towns.`
                    : `${openBranches.length} open.`
                  : "Students and admins belong to a branch."
              }
              to={byUs.branches ? to("branches") : to("branches/add")}
              action="Add branch"
              check={byUs.branches ? "Check them" : undefined}
            />
            <ReadyStep
              done={bankDone}
              label="Add your bank"
              detail={
                d.passInfo?.ready ? (
                  <>
                    You are being paid. Your learners pay{" "}
                    <Money>{kes(d.passInfo.price_kes)}</Money> a month.
                  </>
                ) : bankWaiting ? (
                  "Sent. DriveRush is checking it."
                ) : (
                  "So learners can pay through you and you earn from each pass."
                )
              }
              to={d.passInfo?.ready ? to("passes/price") : to("passes/bank")}
              action="Add bank"
              check={d.passInfo?.ready ? "Check your price" : undefined}
            />
            <ReadyStep
              done={d.students.length > 0}
              label="Add your first students"
              detail={
                d.students.length > 0
                  ? "Added."
                  : noBranch
                    ? "After your first branch."
                    : !takesPayments
                      ? "Once DriveRush has approved your bank."
                      : !canAddStudents
                        ? "Once you accept your agreement with DriveRush."
                        : "By email. Each one gets a link."
              }
              to={`${to("students/add")}?tab=manage`}
              action="Add student"
              waiting={!canAddStudents}
            />
          </ul>
        </Section>
      ) : null}

      {gettingReady && calm ? null : (
        <Section title="Needs you">
          {calm ? (
            <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
              Nothing is waiting.
              {bankWaiting ? " DriveRush is checking the bank you sent." : ""}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {adminNoBranch ? (
                <Need title="No open branch yet">
                  Students are added to a branch. Ask the school's owner to open
                  one.
                </Need>
              ) : null}
              {expired > 0 ? (
                <Need
                  title={
                    expired === 1
                      ? "1 invite has run out"
                      : `${expired} invites have run out`
                  }
                >
                  An invite lasts {INVITE_DAYS} days.{" "}
                  <Link
                    to={`${to("students")}?tab=manage&sstatus=expired`}
                    className={link}
                  >
                    Send {expired === 1 ? "it" : "them"} again
                  </Link>
                </Need>
              ) : null}
            </div>
          )}
        </Section>
      )}

      {/* A brand-new school has no numbers yet: the checklist is the page. */}
      {d.students.length === 0 && gettingReady ? null : (
        <>
          <Section title="At a glance">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatTile
                label="Students"
                icon={LearnerIcon}
                value={active.length}
                note="Paid, their pass running"
                to={`${to("students")}?tab=manage&sstatus=active`}
              />
              <StatTile
                label="Pass ended"
                icon={StarIcon}
                value={ended}
                note="View only, until they renew"
                to={`${to("students")}?tab=manage&sstatus=ended`}
              />
              <StatTile
                label="Waiting to join"
                icon={LearnerIcon}
                value={waiting}
                note="Invited, not signed in yet"
                to={`${to("students")}?tab=manage&sstatus=pending`}
              />
              <EarnedThisMonth rows={d.earnings} to={to("passes")} />
            </div>
          </Section>

          {loaderData ? (
            <div
              className={
                d.canManage
                  ? "grid gap-x-8 gap-y-10 *:min-w-0 sm:gap-y-12 lg:grid-cols-2"
                  : "grid *:min-w-0"
              }
            >
              <NewStudents weeks={loaderData.weeks} />
              {d.canManage ? (
                <PassesEarned
                  months={loaderData.revenue}
                  moneyTo={to("money")}
                />
              ) : null}
            </div>
          ) : null}

          <ClassThisWeek
            schoolId={d.school.id}
            overview={d.classOverview}
            multiBranch={d.branches.length > 1}
            shape={classShape(d.students)}
            branchName={(id) =>
              d.branches.find((b) => b.id === id)?.name ?? "No branch"
            }
          />

          {loaderData ? (
            <TopOfClass
              top={loaderData.top}
              // Points come from practice: those who practised this week.
              rows={
                active.filter(
                  (s) =>
                    s.lastPractisedAt !== null &&
                    Date.parse(s.lastPractisedAt) > Date.now() - 7 * 864e5,
                ).length
              }
            />
          ) : null}

          <Section
            title="Newest students"
            actions={
              <Button asChild variant="quiet-rush" size="sm" className="px-0">
                <Link to={to("students")} prefetch="intent">
                  All students
                  <Icon icon={ArrowRightIcon} size={14} />
                </Link>
              </Button>
            }
          >
            {latest.length === 0 ? (
              <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
                No students yet. Add this week's class by email: each one gets
                an email with a link.
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
                {latest.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {s.name ?? s.email}
                      </span>
                      <span className="block truncate text-[13px] text-ink-3">
                        {s.name ? `${s.email} · ` : ""}
                        {branchName(s.branchId)}
                      </span>
                    </span>
                    {s.inviteExpired ? (
                      <Badge variant="outline">Invite expired</Badge>
                    ) : s.status === "pending" ? (
                      <Badge variant="amber">Waiting for them</Badge>
                    ) : s.status === "active" ? (
                      <Badge variant="green">Paid</Badge>
                    ) : (
                      <Badge variant="outline">Pass ended</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
      {d.role === "admin" ? (
        <LeaveSchool schoolId={d.school.id} name={d.school.name} />
      ) : null}
    </>
  );
}

/**
 * A branch admin leaving the school on their own (owner, 2026-11-28). The
 * owner cannot: a school's owner changes only when DriveRush hands it over.
 */
function LeaveSchool({ schoolId, name }: { schoolId: string; name: string }) {
  const { busy, submit } = useInlineAction(
    `leave-school:${schoolId}`,
    schoolPath(schoolId),
  );
  return (
    <Section title="You" description={`You are an admin of ${name}.`}>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" size="sm" disabled={busy}>
            Leave this school
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              You stop seeing its students and their progress. Its owner can add
              you again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void submit({ intent: "leave-school" })}
            >
              Leave the school
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
