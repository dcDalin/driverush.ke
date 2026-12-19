import { Icon } from "@workspace/ui/components/icons/icon";
import { LiveIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";

import { useClass } from "~/lib/class/store";
import { useTicker } from "~/lib/class/use-ticker";
import { clockLabel } from "~/lib/classes";

/** The class's clock: how long it has run, or that it has not started. */
export function ClassClock() {
  const status = useClass((s) => s.room.status);
  const startedAt = useClass((s) => s.room.startedAt);
  const now = useTicker(1000, status === "live");
  if (status !== "live" || startedAt === null) {
    return <Badge variant="outline">Not started</Badge>;
  }
  return (
    <Badge variant="rush">
      <Icon icon={LiveIcon} />
      <span className="tabular-nums">
        LIVE {clockLabel((now - startedAt) / 1000)}
      </span>
    </Badge>
  );
}
