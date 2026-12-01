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
import * as React from "react";
import { Link, useFetcher } from "react-router";
import { toast } from "sonner";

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
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { refreshEntitlement } from "~/lib/auth/entitlement";
import { inviteDay } from "~/lib/school/invites";
import { cn } from "~/lib/utils";
import type { action, loader } from "~/routes/api/me.school-invites";

export const SCHOOL_INVITES_PATH = "/api/me/school-invites";

export function MySchool({
  userId,
  page = false,
  onGo,
}: {
  userId: string;
  /** On its own page: say so when there is nothing, instead of hiding. */
  page?: boolean;
  /** Called when a link leaves the menu (to close it). */
  onGo?: () => void;
}) {
  // Keyed by the person: after a sign-out and another sign-in on the same
  // page, the last person's schools are never shown.
  const list = useFetcher<typeof loader>({ key: `school-invites:${userId}` });

  React.useEffect(() => {
    if (list.state === "idle" && !list.data) list.load(SCHOOL_INVITES_PATH);
  }, [list]);

  const invites = list.data?.invites ?? [];
  const enrolments = list.data?.enrolments ?? [];
  const reload = () => {
    list.load(SCHOOL_INVITES_PATH);
    void refreshEntitlement(userId);
  };
  if (enrolments.length === 0 && invites.length === 0) {
    return page && list.data ? (
      <p className="text-[14px] text-ink-2">
        No school is waiting for you. When a driving school adds your email, it
        shows here for you to join.
      </p>
    ) : null;
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        !page && "mb-3 border-b border-line pb-3",
      )}
    >
      {enrolments.map((enrolment) => (
        <EnrolmentRow
          key={enrolment.id}
          enrolment={enrolment}
          onDone={reload}
        />
      ))}
      {invites.map((invite) => (
        <InviteRow
          key={invite.id}
          invite={invite}
          onAnswered={reload}
          onGo={onGo}
        />
      ))}
    </div>
  );
}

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
}: {
  enrolment: { id: string; school: string; branch: string };
  onDone: () => void;
}) {
  const { submit, busy } = useAnswer(`school-leave:${enrolment.id}`, onDone);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[13px] text-ink-2">
        With <span className="font-semibold text-ink">{enrolment.school}</span>
        {enrolment.branch && ` (${enrolment.branch})`}
      </p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" size="sm" variant="ghost" disabled={busy}>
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
}: {
  invite: { id: string; school: string; branch: string; expiresAt: string };
  onAnswered: () => void;
  onGo?: () => void;
}) {
  const { submit, busy, sent } = useAnswer(
    `school-invite:${invite.id}`,
    onAnswered,
  );
  return (
    <div className="flex flex-col gap-1.5" aria-busy={busy || undefined}>
      <p className="text-[13px] text-ink-2">
        <span className="font-semibold text-ink">{invite.school}</span>
        {invite.branch && ` (${invite.branch})`} added you. Join by getting your
        pass through them. Open until {inviteDay(invite.expiresAt)}.
      </p>
      <div className="flex gap-2">
        <Button asChild size="sm" variant="rush" disabled={busy}>
          <Link to={`/pass?invite=${invite.id}`} onClick={onGo}>
            Join
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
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
