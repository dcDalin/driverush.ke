import { Icon } from "@workspace/ui/components/icons/icon";
import { CalendarIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import { LiveHeader } from "~/components/live-header";
import { addToCalendar } from "~/lib/calendar";
import { closedReason } from "~/lib/class-actions";
import { classState, type LiveClass } from "~/lib/classes";

export function ClassClosed({
  liveClass,
  now,
  mainOrigin,
}: {
  liveClass: LiveClass;
  now: Date;
  mainOrigin: string;
}) {
  const reason = closedReason(liveClass, now);
  if (!reason) return null;
  return (
    <>
      <LiveHeader />
      <main className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
        <p className="text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">
          {liveClass.title}
        </p>
        <h1 className="font-headline text-4xl tracking-tight text-ink">
          {reason.title}
        </h1>
        <p className="text-ink-3">{reason.text}</p>
        {reason.action === "back" &&
        classState(liveClass, now) === "upcoming" ? (
          <p className="max-w-md text-sm text-ink-2">
            {liveClass.about} With {liveClass.instructor}, {liveClass.school}
            {liveClass.branch ? `, ${liveClass.branch}` : ""}.
          </p>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2">
          {classState(liveClass, now) === "upcoming" && !liveClass.refusal ? (
            <Button
              variant="ink"
              className="rounded-full"
              onClick={() => addToCalendar(liveClass, window.location.href)}
            >
              <Icon icon={CalendarIcon} size={16} />
              Add to my calendar
            </Button>
          ) : null}
          {reason.action === "renew" ? (
            <Button asChild variant="rush" className="rounded-full">
              <a href={`${mainOrigin}/pass`}>Renew your pass</a>
            </Button>
          ) : null}
          {reason.action === "replay" ? (
            <Button asChild variant="rush" className="rounded-full">
              <Link to={`/c/${liveClass.id}/replay`}>Watch again</Link>
            </Button>
          ) : null}
          <Button asChild variant="paper" className="rounded-full">
            <Link to="/">My classes</Link>
          </Button>
        </div>
      </main>
    </>
  );
}
