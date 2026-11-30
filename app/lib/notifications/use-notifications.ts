/**
 * The bell's list and unread count (owner, 2026-11-30), from
 * `/api/me/notifications` through a fetcher keyed by person and school, so
 * another sign-in never shows the last person's. It reads again when the
 * person's own topic says a notification came (`user-topic.ts`), when the
 * topic (re)connects, when the window comes back into focus, and when the
 * phone is back online. Marking read shows at once (optimistic) and is
 * sent in the background.
 */
import * as React from "react";
import { useFetcher } from "react-router";

import type { NotificationRow } from "~/database/notifications";
import { useSession } from "~/lib/auth/session";
import { onUserEvent } from "~/lib/realtime/user-topic";

type Answer = {
  items: NotificationRow[];
  counts: { schoolId: string | null; unread: number }[];
};

const PATH = "/api/me/notifications";

export function useNotifications(schoolId: string | null) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const list = useFetcher<Answer>({
    key: `notifications:${userId ?? "none"}:${schoolId ?? "all"}`,
  });
  const mark = useFetcher({ key: `notifications-read:${userId ?? "none"}` });
  const [readNow, setReadNow] = React.useState<Set<string>>(new Set());
  const [allRead, setAllRead] = React.useState(false);

  const href = schoolId ? `${PATH}?school=${schoolId}` : PATH;
  const load = React.useCallback(() => {
    if (!userId) return;
    setAllRead(false);
    void list.load(href);
    // `list.load` is stable enough; the key changes with the person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, href]);

  React.useEffect(() => {
    if (!userId) return;
    load();
    // A burst (a class added at once) reads once.
    let timer = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(load, 800);
    };
    const stopNote = onUserEvent(userId, "notification", soon);
    const stopReady = onUserEvent(userId, "ready", soon);
    window.addEventListener("focus", soon);
    window.addEventListener("online", soon);
    return () => {
      window.clearTimeout(timer);
      stopNote();
      stopReady();
      window.removeEventListener("focus", soon);
      window.removeEventListener("online", soon);
    };
  }, [userId, load]);

  const items = (list.data?.items ?? []).map((n) =>
    allRead || readNow.has(n.id)
      ? { ...n, read_at: n.read_at ?? new Date().toISOString() }
      : n,
  );
  const counted = list.data?.counts ?? [];
  const serverUnread = schoolId
    ? (counted.find((c) => c.schoolId === schoolId)?.unread ?? 0)
    : counted.reduce((sum, c) => sum + c.unread, 0);
  const unread = allRead
    ? 0
    : Math.max(
        0,
        serverUnread -
          (list.data?.items ?? []).filter(
            (n) => !n.read_at && readNow.has(n.id),
          ).length,
      );

  const markRead = (ids: string[]) => {
    if (ids.length === 0) return;
    setReadNow((now) => new Set([...now, ...ids]));
    void mark.submit({ ids: ids.join(",") }, { method: "POST", action: PATH });
  };
  const markAllRead = () => {
    setAllRead(true);
    void mark.submit(schoolId ? { all: "1", school: schoolId } : { all: "1" }, {
      method: "POST",
      action: PATH,
    });
  };

  return {
    signedIn: Boolean(userId),
    loading: list.state === "loading" && !list.data,
    items,
    unread,
    markRead,
    markAllRead,
    reload: load,
  };
}
