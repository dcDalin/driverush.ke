/**
 * The notifications page by time and id (owner, 2026-12-06): rows made in
 * one transaction share a time, and a page that ends inside them goes on
 * from the last row, skipping none. Needs the local stack.
 */
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import {
  listMyNotifications,
  notificationCursor,
  readNotificationCursor,
} from "~/database/notifications";

import { makeAccount } from "./helpers";

const sql = postgres(
  "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
  { max: 1, onnotice: () => {} },
);

afterAll(() => sql.end());

describe("notification pages", () => {
  it("never skips rows that share a time", async () => {
    const me = await makeAccount("notif-paging");
    const at = new Date(Date.now() - 60_000).toISOString();
    await sql`
      insert into public.notifications (recipient_id, kind, dedupe_key, created_at)
      select ${me.id}, 'student_invited', 'paging-' || g, ${at}::timestamptz
        from generate_series(1, 5) as g`;

    const seen: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 5 && seen.length < 5; i += 1) {
      const page = await listMyNotifications(me.client, {
        ...readNotificationCursor(cursor),
        limit: 2,
      });
      if (page.length === 0) break;
      seen.push(...page.map((n) => n.id));
      cursor = notificationCursor(page.at(-1)!);
    }
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
  });

  it("reads a bare time from an older link, and ignores rubbish", () => {
    expect(readNotificationCursor("2026-12-01T09:00:00.000Z")).toEqual({
      before: "2026-12-01T09:00:00.000Z",
      beforeId: null,
    });
    expect(readNotificationCursor("not a time")).toEqual({
      before: null,
      beforeId: null,
    });
  });
});
