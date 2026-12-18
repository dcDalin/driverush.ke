/**
 * On a dashboard (a school's, the console) when the connection drops: the
 * page keeps what it last showed, says when that was, and changes are held
 * back until the connection is back (`refuseOffline`). It re-reads by itself
 * once online again (`useLiveRevalidate`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { WarningIcon } from "@workspace/ui/components/icons/icons";
import * as React from "react";

import { kenyaDates } from "~/lib/kenya-dates";
import { useOnline } from "~/lib/offline/use-online";

const TIME = kenyaDates({
  hour: "numeric",
  minute: "2-digit",
});

export function OfflineBanner() {
  const online = useOnline();
  const [since, setSince] = React.useState<number | null>(null);
  React.useEffect(() => {
    setSince(online ? null : Date.now());
  }, [online]);
  if (online) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-[14px] text-ink"
    >
      <Icon icon={WarningIcon} size={16} className="mt-0.5 shrink-0" />
      <span>
        You're offline. Showing what you last saw
        {since ? ` at ${TIME.format(new Date(since))}` : ""}. Changes wait until
        you're back online.
      </span>
    </div>
  );
}
