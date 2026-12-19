/** Small reads of the class that several screens share. */
import { driveQueue, handsUp, learners } from "@workspace/live-protocol/room";
import { useMemo } from "react";

import { useClass } from "./store";
import { useTicker } from "./use-ticker";

/** The time left of the turn on the wheel, or null. */
export function useTurnLeft(): number | null {
  const endsAt = useClass((s) => s.room.control.endsAt);
  const now = useTicker(250, endsAt !== null);
  return endsAt === null ? null : Math.max(0, endsAt - now);
}

/** Chat messages not read yet, for the chat button's badge. */
export function useUnread(): number {
  return useClass((s) => Math.max(0, s.room.chat.length - s.chatRead));
}

/** How many learners, hands up and asking to drive. */
export function useCounts() {
  const people = useClass((s) => s.room.people);
  return useMemo(
    () => ({
      learners: learners(people).length,
      hands: handsUp(people).length,
      queue: driveQueue(people).length,
    }),
    [people],
  );
}
