/**
 * One quiet line on the course page about working offline
 * (`theory-offline.ts`): that the lessons are saved on this phone, or, with
 * no connection, that what the learner does is kept and sent later.
 * Nothing shows until there is something true to say.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { DoneIcon, DownloadIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";

import { useTheoryOffline } from "~/lib/lesson/theory-offline";

export function OfflineNote({ className }: { className?: string }) {
  const { saved, online } = useTheoryOffline();
  if (online && !saved) return null;
  return (
    <p
      role="status"
      className={cn(
        "m-0 flex items-start gap-2 text-[13.5px] leading-snug text-ink-3",
        className,
      )}
    >
      <Icon
        icon={online ? DoneIcon : DownloadIcon}
        size={16}
        className="mt-0.5 shrink-0"
      />
      {online
        ? "The lessons are saved on this device: they play with no connection."
        : saved
          ? "You are offline. Lessons still work, and what you do is sent when you are back online."
          : "You are offline. Lessons you have opened still work."}
    </p>
  );
}
