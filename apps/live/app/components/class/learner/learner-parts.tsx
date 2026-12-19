/**
 * Pieces of the learner's screen shared by its two layouts (the phone's
 * and tablet's, and the computer's game frame in `hud/`).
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

import { useClass } from "~/lib/class/store";

export function LeaveClass({
  onLeave,
  className,
}: {
  onLeave: () => void;
  className?: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="quiet" size="sm" className={className ?? "shrink-0"}>
          Leave
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave the class?</AlertDialogTitle>
          <AlertDialogDescription>
            You can come back in while it runs. If you were in line to drive,
            you lose your place.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction onClick={onLeave}>Leave</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Over the board: the class not started yet, or ended. */
export function ClassOverlays({ instructor }: { instructor: string }) {
  const status = useClass((s) => s.room.status);
  return (
    <>
      {status === "waiting" ? (
        <div className="absolute inset-0 grid place-items-center bg-ink/30 p-4">
          <div className="flex max-w-xs flex-col items-center gap-2 rounded-2xl bg-surface p-5 text-center shadow-xl">
            <span className="relative flex size-3">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-rush opacity-60" />
              <span className="relative inline-flex size-3 rounded-full bg-rush" />
            </span>
            <p className="font-display text-lg font-semibold text-ink">
              {instructor} is getting the board ready
            </p>
            <p className="text-sm text-ink-3">
              The class starts in a moment. Look round the board while you wait.
            </p>
          </div>
        </div>
      ) : null}
      {status === "ended" ? (
        <div className="absolute inset-0 grid place-items-center bg-ink/40 p-4">
          <p className="rounded-2xl bg-surface p-5 font-display text-lg font-semibold text-ink shadow-xl">
            The class has ended
          </p>
        </div>
      ) : null}
    </>
  );
}
