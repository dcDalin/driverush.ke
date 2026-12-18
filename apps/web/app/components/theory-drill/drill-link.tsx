/**
 * The way into the theory drill, on the Theory page and the course map: a
 * tile in the trainers' look with how many questions are known and,
 * without a pass, the day's free rounds left. The counts are the phone's,
 * so they are drawn once the page runs (the server's page has none).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronRightIcon,
  SoundIcon,
} from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { PassBadge } from "~/components/pass/pass-badge";
import { DRILL_QUESTION_COUNT, DRILL_QUESTIONS } from "~/data/theory-drill";
import { hasFullAccess, useEntitlement } from "~/lib/auth/entitlement";
import { masteredCount } from "~/lib/pelican-progress";
import { FREE_SIGN_ROUNDS, roundsToday } from "~/lib/signs/limits";
import { useDrillStore } from "~/lib/theory-drill-store";

const IDS = DRILL_QUESTIONS.map((q) => q.id);

export function DrillLink({ className }: { className?: string }) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const progress = useDrillStore((s) => s.progress);
  const rounds = useDrillStore((s) => s.rounds);
  const full = hasFullAccess(useEntitlement());

  const known = mounted ? masteredCount(progress, IDS) : 0;
  const left = Math.max(0, FREE_SIGN_ROUNDS - roundsToday(rounds));
  const line = !mounted
    ? `${DRILL_QUESTION_COUNT} questions, read out loud`
    : `${known} of ${DRILL_QUESTION_COUNT} known · ${
        full
          ? "as many rounds as you like"
          : left === 0
            ? "today's free rounds played"
            : `${left} of ${FREE_SIGN_ROUNDS} free rounds left today`
      }`;

  return (
    <Link
      to="/theory/drill"
      data-drill-link
      className={cn(
        "group flex min-h-[76px] raised items-center gap-3 rounded-3xl border border-line bg-surface p-3 text-left text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:ring-2 focus-visible:ring-rush",
        className,
      )}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-state-now-soft text-state-now">
        <Icon icon={SoundIcon} size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[16px] leading-snug font-semibold">
          Theory drill
        </span>
        <span className="text-[13px] leading-snug text-ink-3">{line}</span>
        {mounted && !full ? (
          <span className="flex flex-wrap gap-1.5">
            <PassBadge decorative label="Unlimited with a pass" />
          </span>
        ) : null}
      </span>
      <Icon
        icon={ChevronRightIcon}
        size={18}
        aria-hidden
        className="shrink-0 text-ink-3"
      />
    </Link>
  );
}
