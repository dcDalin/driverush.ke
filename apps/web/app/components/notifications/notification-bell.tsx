/**
 * The notification bell (owner, 2026-11-30): in a school dashboard's top bar
 * (that school's), the console's (everything for staff) and the site's
 * account area (a learner's). A red count of unread; open, the newest,
 * each a link that marks it read; "Mark all read"; the whole list and the
 * settings one tap away. It updates live (`useNotifications`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { BellIcon, SettingsIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { useSession } from "~/lib/auth/session";
import { useMe } from "~/lib/auth/use-me";
import { notificationWords } from "~/lib/notifications/kinds";
import { useNotifications } from "~/lib/notifications/use-notifications";
import { sinceDay } from "~/lib/progress/format";

/**
 * The list before its first answer on this phone (later openings draw the
 * kept one): rows the height of a notification's on a phone, a title, two
 * lines of body and the school and day under it.
 */
function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading notifications">
      {Array.from({ length: 3 }, (_, i) => (
        <div
          key={i}
          aria-hidden
          className="flex flex-col gap-0.5 border-b border-line px-5 py-3 last:border-b-0"
        >
          <span className="flex h-[21px] items-center">
            <Skeleton className="h-3.5 w-3/5 rounded-full bg-line" />
          </span>
          <span className="grid h-[39px] content-center gap-2">
            <Skeleton className="h-3 w-full rounded-full bg-line" />
            <Skeleton className="h-3 w-3/5 rounded-full bg-line" />
          </span>
          <span className="flex h-[18px] items-center">
            <Skeleton className="h-2.5 w-1/3 rounded-full bg-line" />
          </span>
        </div>
      ))}
    </SkeletonGroup>
  );
}

export function NotificationBell({
  schoolId = null,
  className,
}: {
  /** One school's notifications (its dashboard), else all of them. */
  schoolId?: string | null;
  className?: string;
}) {
  const n = useNotifications(schoolId);
  const session = useSession();
  const me = useMe();
  const [open, setOpen] = React.useState(false);
  if (!n.signedIn) {
    // Before the browser has read the session: the bell's place, kept for
    // someone signed in (the wall's profile, or the head script's hint),
    // so the top bar does not shift when it lands (owner, 2026-12-05).
    if (session.status !== "loading") return null;
    return (
      <Skeleton
        data-slot="bell-skeleton"
        className={cn(
          "size-8 shrink-0 rounded-full bg-line",
          !me && "hidden session-hint:block",
          className,
        )}
      />
    );
  }
  const label =
    n.unread > 0
      ? `Notifications, ${n.unread} unread`
      : "Notifications, none unread";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          className={cn("relative", className)}
        >
          <Icon icon={BellIcon} size={18} />
          {n.unread > 0 ? (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-rush px-1 text-[10px] leading-4 font-bold text-primary-foreground tabular-nums"
            >
              {n.unread > 99 ? "99+" : n.unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="w-[min(92vw,380px)] overflow-hidden rounded-3xl p-0 shadow-lg"
        aria-label="Notifications"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line py-2.5 pr-2.5 pl-5">
          <p className="m-0 font-display text-[15px] font-bold">
            Notifications
          </p>
          <div className="flex items-center gap-1">
            {n.unread > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={n.markAllRead}
              >
                Mark all read
              </Button>
            ) : null}
            <Button
              asChild
              variant="ghost"
              size="icon-sm"
              className="rounded-full"
            >
              <Link
                to="/account/notifications/settings"
                aria-label="Notification settings"
                onClick={() => setOpen(false)}
              >
                <Icon icon={SettingsIcon} size={16} />
              </Link>
            </Button>
          </div>
        </div>
        {n.loading ? (
          <ListSkeleton />
        ) : n.items.length === 0 ? (
          <p className="m-0 px-5 py-10 text-center text-[14px] text-ink-3">
            Nothing yet. What happens shows here.
          </p>
        ) : (
          <ul className="m-0 max-h-[min(70vh,420px)] list-none overflow-y-auto p-0">
            {n.items.map((item) => {
              const words = notificationWords(item.kind, item.params);
              const body = (
                <span className="flex flex-col gap-0.5">
                  <span
                    className={cn(
                      "text-[14px]",
                      item.read_at ? "text-ink-2" : "font-semibold text-ink",
                    )}
                  >
                    {words.title}
                  </span>
                  {words.body ? (
                    <span className="text-[13px] text-ink-3">{words.body}</span>
                  ) : null}
                  <span className="text-[12px] text-ink-3">
                    {[item.school_name, sinceDay(item.created_at)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              );
              return (
                <li
                  key={item.id}
                  className="border-b border-line last:border-b-0"
                >
                  {item.path ? (
                    <Link
                      to={item.path}
                      className="flex gap-2.5 px-5 py-3 transition-colors hover:bg-paper-2"
                      onClick={() => {
                        if (!item.read_at) n.markRead([item.id]);
                        setOpen(false);
                      }}
                    >
                      {item.read_at ? null : (
                        <span
                          aria-label="Unread"
                          className="mt-1.5 size-2 shrink-0 rounded-full bg-rush"
                        />
                      )}
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-2.5 px-5 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="border-t border-line p-2.5">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="w-full rounded-full"
          >
            <Link to="/account/notifications" onClick={() => setOpen(false)}>
              See all
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
