import { Icon } from "@workspace/ui/components/icons/icon";
import {
  LiveIcon,
  LockIcon,
  PlayIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Card, CardContent } from "@workspace/ui/components/ui/card";
import { Link } from "react-router";

import { classAction } from "~/lib/class-actions";
import {
  classState,
  isStaff,
  lengthLabel,
  type LiveClass,
  ROLE_LABEL,
  whenLabel,
} from "~/lib/classes";

export function ClassCard({
  liveClass,
  now,
  mainOrigin,
}: {
  liveClass: LiveClass;
  now: Date;
  mainOrigin: string;
}) {
  const state = classState(liveClass, now);
  const action = classAction(liveClass, now, mainOrigin);
  const live = state === "live";
  return (
    <Card
      data-testid={`class-${liveClass.id}`}
      className="gap-0 rounded-2xl py-5"
    >
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={live ? "rush" : "default"}>
              {live ? <Icon icon={LiveIcon} /> : null}
              {whenLabel(liveClass, now)}
            </Badge>
            {/* Learner is the usual: only teaching is said. */}
            {isStaff(liveClass.role) ? (
              <Badge variant="ink">{ROLE_LABEL[liveClass.role]}</Badge>
            ) : null}
            {liveClass.refusal === "pass_ended" ? (
              <Badge variant="amber">
                <Icon icon={LockIcon} />
                Pass ended
              </Badge>
            ) : null}
          </div>
          <h3 className="font-display text-lg leading-snug font-semibold text-ink">
            {liveClass.title}
          </h3>
          <p className="text-sm text-ink-3">
            {liveClass.school}
            {liveClass.branch ? `, ${liveClass.branch}` : ""} ·{" "}
            {liveClass.instructor === "You" ? "" : `${liveClass.instructor} · `}
            {lengthLabel(
              state === "ended" && liveClass.recording
                ? liveClass.recording.minutes
                : liveClass.minutes,
            )}
            {isStaff(liveClass.role) ? ` · ${liveClass.invited} invited` : ""}
          </p>
        </div>
        {action.kind === "link" ? (
          <Button
            asChild
            variant={
              live || action.label === "Open the room" ? "rush" : "paper"
            }
            className="rounded-full sm:w-auto"
          >
            {action.external ? (
              <a href={action.to}>{action.label}</a>
            ) : (
              <Link to={action.to}>
                {action.label === "Watch again" ? (
                  <Icon icon={PlayIcon} size={16} />
                ) : null}
                {action.label}
              </Link>
            )}
          </Button>
        ) : (
          <p className="shrink-0 text-sm text-ink-3">{action.label}</p>
        )}
      </CardContent>
    </Card>
  );
}
