/**
 * The learner's schools, in the account menu and on `/account/schools`
 * (owner, 2026-11-30: a learner joins a school by paying its pass): any
 * school waiting for them (Join goes to that school's checkout,
 * `/pass?invite=`; No thanks stays private to the learner), and the schools
 * they are enrolled with (with "Leave"). Which pass the app loads is chosen
 * in `MyPasses`.
 *
 * Data comes from the `/api/me/school-invites` resource route through typed
 * fetchers: one loads the list, one per row posts the answer.
 */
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
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link, useFetcher } from "react-router";
import { toast } from "sonner";

import { ACCOUNT_CARD } from "~/components/account/account-page";
import { refreshEntitlement, useTracks } from "~/lib/auth/entitlement";
import { keptMenu } from "~/lib/auth/menu-kept";
import { inviteDay } from "~/lib/school/invites";
import type { action, loader } from "~/routes/api/me.school-invites";

export const SCHOOL_INVITES_PATH = "/api/me/school-invites";

/** Keyed by the person: after a sign-out and another sign-in on the same
 * page, the last person's schools are never shown (the menu warms it). */
export const schoolInvitesKey = (userId: string) => `school-invites:${userId}`;

/** The page's card when no school is waiting, shared with its skeleton. */
const EMPTY_CARD = cn(
  ACCOUNT_CARD,
  "m-0 px-6 py-8 text-center text-[15px] leading-relaxed text-pretty text-ink-3",
);
const EMPTY_WORDS =
  "No school is waiting for you. When a driving school adds your email, it shows here for you to join.";

/**
 * The page's schools before they are read, on a full load with nothing
 * kept on the phone (owner, 2026-12-05): the empty card most learners
 * see, its words drawn as skeleton bars in their own lines (transparent
 * text on a line-coloured, cloned background), so it wraps as the real
 * card does at every width.
 */
export function MySchoolSkeleton() {
  return (
    <SkeletonGroup label="Loading your schools">
      <p aria-hidden className={EMPTY_CARD}>
        <span className="dr-skeleton rounded-full bg-line box-decoration-clone text-transparent">
          {EMPTY_WORDS}
        </span>
      </p>
    </SkeletonGroup>
  );
}

export function MySchool({
  userId,
  page = false,
  onGo,
  initial,
}: {
  userId: string;
  /** Read with the page (its loader): shown at once, not asked again. */
  initial?: SchoolsAnswer;
  /** On its own page: say so when there is nothing, instead of hiding. */
  page?: boolean;
  /** Called when a link leaves the menu (to close it). */
  onGo?: () => void;
}) {
  const list = useFetcher<typeof loader>({ key: schoolInvitesKey(userId) });
  // In the menu: the last answer this phone had (the menu keeps each one),
  // drawn at once so nothing below it shifts when the fresh one lands.
  const [kept] = React.useState(() =>
    page ? null : keptMenu<SchoolsAnswer>(userId, "schools"),
  );
  const tracks = useTracks();

  React.useEffect(() => {
    // Never offline: a fetcher's failed load would take the page down.
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (!initial && list.state === "idle" && !list.data)
      list.load(SCHOOL_INVITES_PATH);
  }, [initial, list]);

  const answer = list.data ?? initial ?? kept;
  const invites = answer?.invites ?? [];
  const enrolments = answer?.enrolments ?? [];
  const reload = () => {
    list.load(SCHOOL_INVITES_PATH);
    void refreshEntitlement(userId);
  };
  if (!answer && !page && list.state === "loading") {
    // A first opening on this phone: a row for each school they have a pass
    // with (their enrolments, near enough), so the menu opens at its size.
    const expected = tracks.filter((t) => t.school_id !== null).length;
    return expected > 0 ? <SchoolRowsSkeleton rows={expected} /> : null;
  }
  if (enrolments.length === 0 && invites.length === 0) {
    return page && answer ? <p className={EMPTY_CARD}>{EMPTY_WORDS}</p> : null;
  }

  return (
    <div
      className={cn(
        "flex flex-col",
        page ? "gap-4" : "mb-3 gap-2 border-b border-line pb-3",
      )}
    >
      {enrolments.map((enrolment) => (
        <EnrolmentRow
          key={enrolment.id}
          enrolment={enrolment}
          onDone={reload}
          page={page}
        />
      ))}
      {invites.map((invite) => (
        <InviteRow
          key={invite.id}
          invite={invite}
          onAnswered={reload}
          onGo={onGo}
          page={page}
        />
      ))}
    </div>
  );
}

/**
 * An enrolment's row before it is known, at the row's own height: two
 * lines of words (13px, wrapped in the menu's width), then Leave.
 */
function SchoolRowsSkeleton({ rows }: { rows: number }) {
  return (
    <SkeletonGroup
      label="Loading your schools"
      className="mb-3 flex flex-col gap-2 border-b border-line pb-3"
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden className="flex flex-col gap-2">
          <div className="grid h-[39px] content-center gap-2">
            <Skeleton className="h-3 w-48 rounded-full bg-line" />
            <Skeleton className="h-3 w-28 rounded-full bg-line" />
          </div>
          <Skeleton className="h-9 w-20 rounded-full bg-line" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

type SchoolsAnswer = Pick<
  NonNullable<ReturnType<typeof useFetcher<typeof loader>>["data"]>,
  "invites" | "enrolments"
>;

/** One fetcher per row; its answer becomes a toast. */
function useAnswer(key: string, onDone: () => void) {
  const answer = useFetcher<typeof action>({ key });
  React.useEffect(() => {
    if (answer.state !== "idle" || !answer.data) return;
    if (answer.data.ok) {
      toast.success(answer.data.message);
      onDone();
    } else {
      toast.error(answer.data.message);
    }
    // Only when this answer settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer.state, answer.data]);
  const submit = (intent: "decline" | "leave", linkId: string) =>
    answer.submit(
      { intent, linkId },
      { method: "POST", action: SCHOOL_INVITES_PATH },
    );
  return {
    submit,
    busy: answer.state !== "idle",
    sent: answer.formData?.get("intent"),
  };
}

function EnrolmentRow({
  enrolment,
  onDone,
  page,
}: {
  enrolment: { id: string; school: string; branch: string };
  onDone: () => void;
  page: boolean;
}) {
  const { submit, busy } = useAnswer(`school-leave:${enrolment.id}`, onDone);
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2",
        page ? cn(ACCOUNT_CARD, "gap-4 px-6 py-5") : "flex-wrap",
      )}
    >
      <p
        className={cn(
          "m-0 text-ink-2",
          page ? "min-w-0 flex-1 text-[15.5px] leading-relaxed" : "text-[13px]",
        )}
      >
        With <span className="font-semibold text-ink">{enrolment.school}</span>
        {enrolment.branch && ` (${enrolment.branch})`}
      </p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant={page ? "paper" : "ghost"}
            className="rounded-full px-4"
            disabled={busy}
          >
            Leave
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {enrolment.school}?</AlertDialogTitle>
            <AlertDialogDescription>
              They stop seeing your progress now. Your {enrolment.school} pass
              and its progress stay yours until the pass ends. To come back, ask
              the school to add you again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void submit("leave", enrolment.id)}
            >
              Leave the school
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InviteRow({
  invite,
  onAnswered,
  onGo,
  page,
}: {
  invite: { id: string; school: string; branch: string; expiresAt: string };
  onAnswered: () => void;
  onGo?: () => void;
  page: boolean;
}) {
  const { submit, busy, sent } = useAnswer(
    `school-invite:${invite.id}`,
    onAnswered,
  );
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5",
        page && cn(ACCOUNT_CARD, "gap-4 px-6 py-5"),
      )}
      aria-busy={busy || undefined}
    >
      <p
        className={cn(
          "m-0 leading-relaxed text-ink-2",
          page ? "text-[15.5px]" : "text-[13px]",
        )}
      >
        <span className="font-semibold text-ink">{invite.school}</span>
        {invite.branch && ` (${invite.branch})`} added you. Join by getting your
        pass through them. Open until {inviteDay(invite.expiresAt)}.
      </p>
      <div className="flex items-center gap-2">
        <Button
          asChild
          size={page ? "default" : "sm"}
          variant="rush"
          className="rounded-full px-6"
          disabled={busy}
        >
          <Link to={`/pass?invite=${invite.id}`} onClick={onGo}>
            Join
          </Link>
        </Button>
        <Button
          type="button"
          size={page ? "default" : "sm"}
          variant="ghost"
          className="rounded-full"
          isLoading={sent === "decline"}
          disabled={busy}
          onClick={() => submit("decline", invite.id)}
        >
          No thanks
        </Button>
      </div>
    </div>
  );
}
