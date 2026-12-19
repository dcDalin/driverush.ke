import { Icon } from "@workspace/ui/components/icons/icon";
import { PeopleIcon, RecordIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import type { ReactNode } from "react";

import { useCounts } from "~/lib/class/hooks";
import { useClass } from "~/lib/class/store";

import { ClassClock } from "./class-clock";

/**
 * The bar above a class, the same for the instructor and the learners: what
 * the class is and who runs it at the left; recording, how many are in,
 * the clock and the one way out at the right.
 */
export function ClassHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  /** Leave, or End class: always last. */
  action: ReactNode;
}) {
  const recording = useClass((s) => s.room.recording);
  const counts = useCounts();
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line-soft px-3 sm:h-16 sm:px-4">
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-display text-base font-semibold text-ink">
          {title}
        </h1>
        <p className="truncate text-xs text-ink-3">{subtitle}</p>
      </div>
      {recording ? (
        <Badge variant="outline" className="max-sm:hidden">
          <Icon icon={RecordIcon} className="animate-pulse text-rush" />
          Recording
        </Badge>
      ) : null}
      <span
        className="flex shrink-0 items-center gap-1 text-sm text-ink-3 tabular-nums max-sm:hidden"
        title={`${counts.learners} learners in the room`}
      >
        <Icon icon={PeopleIcon} size={16} />
        {counts.learners}
        <span className="sr-only"> learners in the room</span>
      </span>
      <ClassClock />
      {action}
    </header>
  );
}
