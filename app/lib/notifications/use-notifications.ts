/**
 * The bell's list and unread count (owner, 2026-11-30), from
 * `/api/me/notifications`, read for this person and school only, so another
 * sign-in never shows the last person's. It reads again when the person's
 * own topic says a notification came (`user-topic.ts`), and, at most once
 * a minute per tab (`QUIET_MS`), when a page opens, when the topic
 * (re)connects, when the window comes back into focus, and when the phone
 * is back online: each read is a server function, and the topic already
 * says when one comes. Marking read shows at once (optimistic) and is sent in
 * the background. Every answer is kept on the phone
 * (`~/lib/auth/menu-kept`): the bell starts from the last one, so its count
 * and list are there at once and nothing shifts when the fresh one lands.
 *
 * Plain `fetch`, not a router fetcher, on purpose: the bell sits on every
 * page, offline phones included, and a fetcher's failed read is thrown to
 * the page's error boundary. A bell that cannot reach the server keeps its
 * last answer and tries again later; the page it sits on never breaks.
 */
import * as React from "react";

import type { NotificationRow } from "~/database/notifications";
import { keepMenu, keptMenu } from "~/lib/auth/menu-kept";
import { useSession } from "~/lib/auth/session";
import { onUserEvent } from "~/lib/realtime/user-topic";

type Answer = {
  items: NotificationRow[];
  counts: { schoolId: string | null; unread: number }[];
};

const PATH = "/api/me/notifications";

/** Reads not prompted by a notification wait this long after the last one. */
export const QUIET_MS = 60_000;

const readAtKey = (key: string) => `driverush:bell-read:${key}`;

/** When this tab last read this person's and school's bell (0: never). */
function lastReadAt(key: string): number {
  try {
    return Number(sessionStorage.getItem(readAtKey(key)) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function markReadAt(key: string) {
  try {
    sessionStorage.setItem(readAtKey(key), String(Date.now()));
  } catch {
    // Storage blocked: every prompt reads, as before.
  }
}

/** After marking read: every bell of this person reads afresh on its next page. */
function forgetReadAt(userId: string) {
  try {
    const prefix = readAtKey(`${userId}:`);
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(prefix)) sessionStorage.removeItem(k);
    }
  } catch {
    // Storage blocked: nothing was kept quiet.
  }
}

/** The answer with `ids` (or all of them, in `schoolId` or everywhere) read. */
export function withRead(
  data: Answer,
  ids: string[] | "all",
  schoolId: string | null,
): Answer {
  const now = new Date().toISOString();
  const hits = (n: NotificationRow) =>
    ids === "all"
      ? schoolId === null || n.school_id === schoolId
      : ids.includes(n.id);
  const fewer = new Map<string | null, number>();
  for (const n of data.items)
    if (ids !== "all" && !n.read_at && hits(n))
      fewer.set(n.school_id, (fewer.get(n.school_id) ?? 0) + 1);
  return {
    items: data.items.map((n) =>
      !n.read_at && hits(n) ? { ...n, read_at: now } : n,
    ),
    counts: data.counts.map((c) =>
      ids === "all"
        ? schoolId === null || c.schoolId === schoolId
          ? { ...c, unread: 0 }
          : c
        : {
            ...c,
            unread: Math.max(0, c.unread - (fewer.get(c.schoolId) ?? 0)),
          },
    ),
  };
}

async function read(href: string): Promise<Answer | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return null;
  try {
    const res = await fetch(href, {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
    if (!res.ok) return null;
    return (await res.json()) as Answer;
  } catch {
    return null;
  }
}

async function send(fields: Record<string, string>) {
  try {
    await fetch(PATH, {
      method: "POST",
      body: new URLSearchParams(fields),
      credentials: "same-origin",
    });
  } catch {
    // Offline: the next read shows what the server has.
  }
}

export function useNotifications(schoolId: string | null) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const href = schoolId ? `${PATH}?school=${schoolId}` : PATH;
  const [answer, setAnswer] = React.useState<{
    key: string;
    data: Answer;
  } | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [readNow, setReadNow] = React.useState<Set<string>>(new Set());
  const [allRead, setAllRead] = React.useState(false);
  const key = `${userId ?? "none"}:${href}`;
  // Only this person's and this school's answer ever shows.
  const data = answer?.key === key ? answer.data : null;

  const load = React.useCallback(async () => {
    if (!userId) return;
    markReadAt(`${userId}:${href}`);
    setLoading(true);
    const got = await read(href);
    setLoading(false);
    if (!got) return;
    keepMenu(userId, "bell", got, href);
    setAllRead(false);
    setReadNow(new Set());
    setAnswer({ key: `${userId}:${href}`, data: got });
  }, [userId, href]);

  React.useEffect(() => {
    if (!userId) return;
    // The last answer this phone had, shown while the fresh one loads.
    const kept = keptMenu<Answer>(userId, "bell", href);
    const keptKey = `${userId}:${href}`;
    if (kept)
      setAnswer((now) =>
        now?.key === keptKey ? now : { key: keptKey, data: kept },
      );
    // Read just now on another page of this tab: the kept answer is it.
    const quiet = () => Date.now() - lastReadAt(keptKey) < QUIET_MS;
    if (!kept || !quiet()) void load();
    // A burst (a class added at once) reads once.
    let timer = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), 800);
    };
    const unlessQuiet = () => {
      if (!quiet()) soon();
    };
    const stopNote = onUserEvent(userId, "notification", soon);
    const stopReady = onUserEvent(userId, "ready", unlessQuiet);
    window.addEventListener("focus", unlessQuiet);
    window.addEventListener("online", unlessQuiet);
    return () => {
      window.clearTimeout(timer);
      stopNote();
      stopReady();
      window.removeEventListener("focus", unlessQuiet);
      window.removeEventListener("online", unlessQuiet);
    };
  }, [userId, href, load]);

  const items = (data?.items ?? []).map((n) =>
    allRead || readNow.has(n.id)
      ? { ...n, read_at: n.read_at ?? new Date().toISOString() }
      : n,
  );
  const counted = data?.counts ?? [];
  const serverUnread = schoolId
    ? (counted.find((c) => c.schoolId === schoolId)?.unread ?? 0)
    : counted.reduce((sum, c) => sum + c.unread, 0);
  const unread = allRead
    ? 0
    : Math.max(
        0,
        serverUnread -
          (data?.items ?? []).filter((n) => !n.read_at && readNow.has(n.id))
            .length,
      );

  // The phone's copy follows at once, and no bell trusts its own copy for
  // the quiet minute after: a page opened next never shows them unread.
  const keepRead = (ids: string[] | "all") => {
    if (!userId) return;
    forgetReadAt(userId);
    if (data) keepMenu(userId, "bell", withRead(data, ids, schoolId), href);
  };
  const markRead = (ids: string[]) => {
    if (ids.length === 0) return;
    setReadNow((now) => new Set([...now, ...ids]));
    keepRead(ids);
    void send({ ids: ids.join(",") });
  };
  const markAllRead = () => {
    setAllRead(true);
    keepRead("all");
    void send(schoolId ? { all: "1", school: schoolId } : { all: "1" });
  };

  return {
    signedIn: Boolean(userId),
    loading: loading && !data,
    items,
    unread,
    markRead,
    markAllRead,
    reload: () => void load(),
  };
}
