/**
 * The signed-in person's notifications (owner, 2026-11-30), through
 * `supabase/schemas/notifications/functions/notify.sql`: the bell's list and
 * unread counts, marking read, and their switches. Every function answers
 * for the caller only (`auth.uid()` in the database). Reads throw; changes
 * return a Result.
 */
import { orThrow, toResult } from "./result";
import type { FunctionReturns, TypedSupabaseClient } from "./types";

type Client = TypedSupabaseClient;

type Row = FunctionReturns<"my_notifications">[number];
export type NotificationRow = Omit<
  Row,
  "school_id" | "school_name" | "path" | "read_at"
> & {
  school_id: string | null;
  school_name: string | null;
  path: string | null;
  read_at: string | null;
};

/** A page of the caller's notifications, newest first. */
export async function listMyNotifications(
  supabase: Client,
  {
    schoolId = null,
    unreadOnly = false,
    before = null,
    beforeId = null,
    limit = 20,
  }: {
    schoolId?: string | null;
    unreadOnly?: boolean;
    /** Older than this row: its time and (rows share times) its id. */
    before?: string | null;
    beforeId?: string | null;
    limit?: number;
  } = {},
): Promise<NotificationRow[]> {
  return orThrow(
    await supabase.rpc("my_notifications", {
      ...(schoolId ? { p_school_id: schoolId } : {}),
      p_unread_only: unreadOnly,
      ...(before ? { p_before: before } : {}),
      ...(before && beforeId ? { p_before_id: beforeId } : {}),
      p_limit: limit,
    }),
  ) as NotificationRow[];
}

/** Unread per school (`null`: their own, not a school's). */
export async function myUnreadCounts(supabase: Client) {
  const rows = orThrow(await supabase.rpc("my_unread_counts"));
  return rows.map((r) => ({
    schoolId: (r.school_id as string | null) ?? null,
    unread: r.unread,
  }));
}

/** Marks the caller's own read: these, or all (of one school, or all). */
export async function markNotificationsRead(
  supabase: Client,
  {
    ids = null,
    schoolId = null,
  }: { ids?: string[] | null; schoolId?: string | null },
) {
  return toResult(
    await supabase.rpc("mark_notifications_read", {
      ...(ids ? { p_ids: ids } : {}),
      ...(schoolId ? { p_school_id: schoolId } : {}),
    }),
  );
}

type SettingRow = FunctionReturns<"my_notification_settings">[number];
export type NotificationSetting = Omit<SettingRow, "school_id"> & {
  school_id: string | null;
};

/** Every kind the caller may switch, with its switches now. */
export async function myNotificationSettings(
  supabase: Client,
): Promise<NotificationSetting[]> {
  return orThrow(
    await supabase.rpc("my_notification_settings"),
  ) as NotificationSetting[];
}

export async function setNotificationPreference(
  supabase: Client,
  {
    kind,
    schoolId,
    inApp,
    email,
  }: { kind: string; schoolId: string | null; inApp: boolean; email: boolean },
) {
  return toResult(
    await supabase.rpc("set_notification_preference", {
      p_kind: kind,
      p_school_id: schoolId as string,
      p_in_app: inApp,
      p_email: email,
    }),
  );
}

export async function setNotificationScope(
  supabase: Client,
  schoolId: string,
  scope: "all" | "mine" | "none",
) {
  return toResult(
    await supabase.rpc("set_notification_scope", {
      p_school_id: schoolId,
      p_scope: scope,
    }),
  );
}

/**
 * "Stop these emails" from an email's signed link: that kind's email off
 * for that person, everywhere. Service role only (the link is the proof of
 * who; the caller checked its signature).
 */
export async function stopNotificationEmail(
  service: Client,
  { user, kind }: { user: string; kind: string },
) {
  return toResult(
    await service.rpc("stop_notification_email", {
      p_user: user,
      p_kind: kind,
    }),
  );
}

/**
 * The cursor for the page after one ending with this row, as the address
 * carries it (`?before=`): its time and its id, so rows that share a time
 * are never skipped. A bare time (an older link) still works.
 */
export function notificationCursor(row: { created_at: string; id: string }) {
  return `${row.created_at}~${row.id}`;
}

export function readNotificationCursor(value: string | null) {
  if (!value) return { before: null, beforeId: null };
  const [at = "", id = null] = value.split("~");
  if (Number.isNaN(Date.parse(at))) return { before: null, beforeId: null };
  const uuid =
    id &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      ? id
      : null;
  return { before: at, beforeId: uuid };
}
