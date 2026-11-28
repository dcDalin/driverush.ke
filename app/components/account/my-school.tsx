/**
 * The learner's schools, in the account menu and on `/account/schools`: the
 * school they are with this month (with "Leave this school"), and any school
 * waiting for them to say yes. A school that added an email always waits for
 * that yes (owner, 2026-11-28). With two schools waiting, or one while
 * already with a school, the learner chooses (joining ends the current
 * school's month early; that school sees why).
 *
 * Data comes from the `/api/me/school-invites` resource route through typed
 * fetchers: one loads the list, one per row posts the answer.
 */
import * as React from "react";
import { useFetcher } from "react-router";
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
import { cn } from "~/lib/utils";
import type { action, loader } from "~/routes/api/me.school-invites";

export const SCHOOL_INVITES_PATH = "/api/me/school-invites";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
});

export function MySchool({
  userId,
  page = false,
}: {
  userId: string;
  /** On its own page: say so when there is nothing, instead of hiding. */
  page?: boolean;
}) {
  // Keyed by the person: after a sign-out and another sign-in on the same
  // page, the last person's schools are never shown.
  const list = useFetcher<typeof loader>({ key: `school-invites:${userId}` });

  React.useEffect(() => {
    if (list.state === "idle" && !list.data) list.load(SCHOOL_INVITES_PATH);
  }, [list]);

  const invites = list.data?.invites ?? [];
  const current = list.data?.current ?? null;
  const reload = () => {
    list.load(SCHOOL_INVITES_PATH);
    void refreshEntitlement(userId);
  };
  if (!current && invites.length === 0) {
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
      {current && <CurrentRow current={current} onDone={reload} />}
      {invites.map((invite) => (
        <InviteRow
          key={invite.id}
          invite={invite}
          linked={Boolean(current)}
          onAnswered={reload}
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
  const submit = (intent: "join" | "decline" | "leave", linkId: string) =>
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

function CurrentRow({
  current,
  onDone,
}: {
  current: {
    id: string;
    school: string;
    branch: string;
    endsAt: string | null;
  };
  onDone: () => void;
}) {
  const { submit, busy } = useAnswer(`school-leave:${current.id}`, onDone);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[13px] text-ink-2">
        With <span className="font-semibold text-ink">{current.school}</span>
        {current.branch && ` (${current.branch})`}
        {current.endsAt && ` until ${DATE.format(new Date(current.endsAt))}`}
      </p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" size="sm" variant="ghost" disabled={busy}>
            Leave this school
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {current.school}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your month with them ends now: they stop seeing your progress and
              your cars go back to plain. A pass you paid for yourself goes on.
              To come back, ask the school to add you again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction onClick={() => void submit("leave", current.id)}>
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
  linked,
  onAnswered,
}: {
  invite: { id: string; school: string; branch: string };
  linked: boolean;
  onAnswered: () => void;
}) {
  const { submit, busy, sent } = useAnswer(
    `school-invite:${invite.id}`,
    onAnswered,
  );
  return (
    <div className="flex flex-col gap-1.5" aria-busy={busy || undefined}>
      <p className="text-[13px] text-ink-2">
        <span className="font-semibold text-ink">{invite.school}</span>
        {invite.branch && ` (${invite.branch})`} added you.
        {linked && " Joining ends your month with your current school."}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="rush"
          isLoading={sent === "join"}
          disabled={busy}
          onClick={() => submit("join", invite.id)}
        >
          Join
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
