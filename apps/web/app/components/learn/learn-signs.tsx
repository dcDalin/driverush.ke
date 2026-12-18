/**
 * The course map's road signs: both trainers as rows, each with the signs
 * known in it and, without a pass, the day's free rounds left (the Pass
 * chip for unlimited ones), then the sign pages, which are free for
 * everyone. Read from the phone's saved stores once the page is running.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import * as React from "react";
import { Link } from "react-router";

import { FreeBadge, PassBadge } from "~/components/pass/pass-badge";
import { masteredCount, TRAINER_STORAGE_KEYS } from "~/lib/pelican-progress";
import { SIGN_COUNT, SIGN_GAMES, SIGN_IDS } from "~/lib/road-signs";
import {
  DEVICE_KEY,
  FREE_SIGN_ROUNDS,
  roundsToday,
  type SignTrainer,
} from "~/lib/signs/limits";
import { useSignProgress } from "~/lib/use-sign-progress";

const TRAINER_OF: Record<string, SignTrainer> = {
  pelican: "pelican",
  "3d": "signs3d",
};

/** Rounds started today in a trainer, from its store or (a guest) the phone. */
function useRoundsUsed(trainer: SignTrainer, guest: boolean): number | null {
  const [used, setUsed] = React.useState<number | null>(null);
  React.useEffect(() => {
    const read = () => {
      try {
        const key =
          TRAINER_STORAGE_KEYS[trainer === "pelican" ? "pelican" : "3d"];
        const store = JSON.parse(window.localStorage.getItem(key) ?? "{}") as {
          state?: { rounds?: unknown };
        };
        const device: unknown = JSON.parse(
          window.localStorage.getItem(DEVICE_KEY(trainer)) ?? "null",
        );
        setUsed(
          Math.max(
            roundsToday(store.state?.rounds),
            guest ? roundsToday(device) : 0,
          ),
        );
      } catch {
        setUsed(0);
      }
    };
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, [trainer, guest]);
  return used;
}

export function LearnSigns({
  walls,
  guest,
}: {
  /** Passes are on sale and this learner has none: the rounds count. */
  walls: boolean;
  guest: boolean;
}) {
  const progress = useSignProgress();
  return (
    <div className="grid gap-3">
      <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {SIGN_GAMES.map((game) => (
          <TrainerRow
            key={game.slug}
            game={game}
            known={
              progress
                ? masteredCount(
                    progress[game.slug === "3d" ? "3d" : "pelican"],
                    SIGN_IDS,
                  )
                : 0
            }
            trainer={TRAINER_OF[game.slug] ?? "pelican"}
            walls={walls}
            guest={guest}
          />
        ))}
      </ol>
      <Link
        to="/road-signs"
        className="group flex min-h-14 raised items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:ring-2 focus-visible:ring-rush"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold">
            The signs&apos; pages and the chart
          </span>
          <span className="block text-[13px] text-ink-3">
            {SIGN_COUNT} signs, what each means and what to do
          </span>
        </span>
        <FreeBadge />
        <Icon icon={ChevronRightIcon} size={18} className="shrink-0" />
      </Link>
    </div>
  );
}

function TrainerRow({
  game,
  known,
  trainer,
  walls,
  guest,
}: {
  game: (typeof SIGN_GAMES)[number];
  known: number;
  trainer: SignTrainer;
  walls: boolean;
  guest: boolean;
}) {
  const used = useRoundsUsed(trainer, guest);
  const left = used === null ? null : Math.max(0, FREE_SIGN_ROUNDS - used);
  const rounds = !walls
    ? "As many rounds as you like"
    : left === null
      ? `${FREE_SIGN_ROUNDS} free rounds a day`
      : left === 0
        ? "Today's free rounds played. More tomorrow"
        : `${left} of ${FREE_SIGN_ROUNDS} free rounds left today`;
  return (
    <li>
      <Link
        to={game.to}
        data-trainer={trainer}
        className="group flex h-full min-h-[76px] raised items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:ring-2 focus-visible:ring-rush"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-paper-2 text-ink">
          <Icon icon={game.icon} size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[14.5px] leading-snug font-semibold">
            {game.title}
          </span>
          <span className="text-[13px] leading-snug text-ink-3">
            {known} of {SIGN_COUNT} known · {rounds}
          </span>
          {walls ? (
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
    </li>
  );
}
