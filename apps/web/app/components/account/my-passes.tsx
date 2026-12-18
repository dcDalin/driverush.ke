/**
 * The pass switcher (owner, 2026-11-30): a learner with more than one pass
 * (their own, one per school they paid) chooses which one the app loads. Each
 * pass has its own board progress and livery; an ended pass opens read-only.
 *
 *   - `MyPasses`: the list in the account menu and on `/account/schools`.
 *   - `PassChip`: "Playing on: Heltz" above the levels, a menu to switch.
 *
 * Switching saves the board to the pass in use, tells the database
 * (`/api/me/tracks`), and the progress sync brings the other board down and
 * reloads the page (`~/lib/progress/sync`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronDownIcon } from "@workspace/ui/components/icons/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/ui/alert-dialog";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useFetcher } from "react-router";
import { toast } from "sonner";

import { ACCOUNT_CARD } from "~/components/account/account-page";
import type { Track } from "~/database/types";
import { refreshEntitlement, useTracks } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { kenyaDates } from "~/lib/kenya-dates";
import type { action } from "~/routes/api/me.tracks";

export const TRACKS_PATH = "/api/me/tracks";

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
});

/** What a pass is called to the learner. */
export function trackName(track: Track): string {
  return track.school_name ?? "My own progress";
}

/** One line on the pass: running until, ended (view only), or free levels. */
export function trackState(track: Track): string {
  if (track.running && track.pass_ends_at)
    return `Pass until ${DATE.format(new Date(track.pass_ends_at))}`;
  if (track.pass_ends_at)
    return `Ended ${DATE.format(new Date(track.pass_ends_at))}${track.writable ? "" : ", view only"}`;
  return track.school_id ? "No pass yet" : "Free levels";
}

/** Switches the app to another pass: saves first, then the sync reloads. */
export function useSwitchTrack() {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const choose = useFetcher<typeof action>({ key: "choose-track" });
  const [asked, setAsked] = React.useState<Track | null>(null);

  React.useEffect(() => {
    if (choose.state !== "idle" || !choose.data) return;
    if (choose.data.ok) {
      toast("Switching pass…");
      if (userId) void refreshEntitlement(userId);
    } else {
      toast.error(choose.data.message);
    }
    // Only when this answer settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choose.state, choose.data]);

  const confirm = async () => {
    const track = asked;
    setAsked(null);
    if (!track) return;
    if (!navigator.onLine) {
      toast.error("Connect to the internet to switch passes.");
      return;
    }
    const { flushProgress } = await import("~/lib/progress/sync");
    await flushProgress();
    void choose.submit(
      { intent: "choose", trackId: track.track_id },
      { method: "POST", action: TRACKS_PATH },
    );
  };

  const dialog = (
    <AlertDialog
      open={asked !== null}
      onOpenChange={(open) => !open && setAsked(null)}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Switch to {asked ? trackName(asked) : ""}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            The board reloads with your{" "}
            {asked?.school_name ? `${asked.school_name} ` : "own "}
            progress
            {asked && !asked.writable
              ? ". This pass has ended, so you can look but not play past the free levels."
              : "."}{" "}
            What you did on this pass stays saved.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction onClick={() => void confirm()}>
            Switch
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { ask: setAsked, busy: choose.state !== "idle", dialog };
}

/** The account menu's list of passes; hidden with only one. */
export function MyPasses({
  page = false,
  initial,
}: {
  page?: boolean;
  /** Read with the page (its loader), until the browser's copy is in. */
  initial?: Track[];
}) {
  const live = useTracks();
  const tracks = live.length > 0 ? live : (initial ?? live);
  const { ask, busy, dialog } = useSwitchTrack();
  if (tracks.length < 2) return null;
  return (
    <div
      className={cn(
        "flex flex-col",
        page
          ? cn(ACCOUNT_CARD, "gap-4 px-6 py-5")
          : "mb-3 gap-1.5 border-b border-line pb-3",
      )}
    >
      <p
        className={cn(
          "m-0 font-semibold tracking-wide text-ink-3 uppercase",
          page ? "text-[12.5px]" : "text-[12px]",
        )}
      >
        Your passes
      </p>
      {tracks.map((track) => (
        <div
          key={track.track_id}
          className="flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <p
              className={cn(
                "m-0 truncate font-semibold text-ink",
                page ? "font-display text-[16px]" : "text-[13px]",
              )}
            >
              {trackName(track)}
            </p>
            <p
              className={cn(
                "m-0 text-ink-3",
                page ? "text-[13.5px]" : "text-[12px]",
              )}
            >
              {trackState(track)}
            </p>
          </div>
          {track.chosen ? (
            <Badge variant="outline">In use</Badge>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={page ? "paper" : "ghost"}
              className="rounded-full px-4"
              disabled={busy}
              onClick={() => ask(track)}
            >
              Use
            </Button>
          )}
        </div>
      ))}
      {dialog}
    </div>
  );
}

/** "Use my own progress": from a pass that ended back to the learner's own. */
export function UseOwnProgress({ className }: { className?: string }) {
  const tracks = useTracks();
  const { ask, busy, dialog } = useSwitchTrack();
  const own = tracks.find((t) => t.school_id === null);
  if (!own || own.chosen) return null;
  return (
    <>
      <Button
        type="button"
        variant="paper"
        className={className}
        disabled={busy}
        onClick={() => ask(own)}
      >
        Use my own progress
      </Button>
      {dialog}
    </>
  );
}

/** "Playing on: Heltz" above the levels, for a learner with more than one pass. */
export function PassChip({ className }: { className?: string }) {
  const tracks = useTracks();
  const { ask, busy, dialog } = useSwitchTrack();
  const chosen = tracks.find((t) => t.chosen);
  if (tracks.length < 2 || !chosen) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="paper"
            disabled={busy}
            className={cn("max-w-full min-w-0 gap-1.5", className)}
          >
            <span className="truncate">Playing on: {trackName(chosen)}</span>
            <Icon
              icon={ChevronDownIcon}
              size={14}
              className="shrink-0 text-ink-3"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>Your passes</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {tracks.map((track) => (
            <DropdownMenuItem
              key={track.track_id}
              disabled={track.chosen}
              onSelect={() => ask(track)}
              className="flex-col items-start gap-0"
            >
              <span className="font-semibold">{trackName(track)}</span>
              <span className="text-[12px] text-ink-3">
                {track.chosen ? "In use" : trackState(track)}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  );
}
