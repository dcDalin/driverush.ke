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

/** End the class for everyone, or leave a room that has not started. */
export function EndClass({
  onEnd,
  started,
}: {
  onEnd: () => void;
  started: boolean;
}) {
  const send = useClass((s) => s.send);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {started ? (
          <Button variant="rush" className="shrink-0 rounded-full max-sm:px-4">
            End class
          </Button>
        ) : (
          <Button variant="quiet" size="sm" className="shrink-0">
            Leave
          </Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {started ? "End the class for everyone?" : "Leave the room?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {started
              ? "Everyone leaves and sees the class's summary. The recording, if one was made, is kept."
              : "The class has not started. Learners keep waiting until it does or its time passes."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (started) send({ type: "class.end" });
              else onEnd();
            }}
          >
            {started ? "End class" : "Leave"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
