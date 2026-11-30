/**
 * `/api/me/notifications` (owner, 2026-11-30): the signed-in person's
 * notifications for the bell, through a keyed fetcher. GET `?school=` (one
 * school's, else all) `&unread=1` `&before=` (an ISO time, for older ones):
 * the page and the unread counts. POST marks read: `ids` (comma-separated),
 * or everything (`all=1`, of `school` if given). Only ever their own: every
 * read and change answers for the caller in the database. A resource route.
 */
import { data } from "react-router";
import { z } from "zod";

import {
  listMyNotifications,
  markNotificationsRead,
  myUnreadCounts,
} from "~/database/notifications";
import { requireUser } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";

import type { Route } from "./+types/me.notifications";

const QuerySchema = z.object({
  school: z.uuid().nullable().catch(null),
  unread: z.literal("1").nullable().catch(null),
  before: z.iso.datetime({ offset: true }).nullable().catch(null),
});

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await requireUser(request);
  const q = QuerySchema.parse({
    school: url.searchParams.get("school"),
    unread: url.searchParams.get("unread"),
    before: url.searchParams.get("before"),
  });
  const [items, counts] = await Promise.all([
    listMyNotifications(supabase, {
      schoolId: q.school,
      unreadOnly: q.unread === "1",
      before: q.before,
    }),
    myUnreadCounts(supabase),
  ]);
  return data({ items, counts }, { headers });
}

const MarkSchema = z.object({
  ids: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").filter(Boolean) : null))
    .pipe(z.array(z.uuid()).max(50).nullable()),
  all: z.literal("1").optional(),
  school: z.uuid().optional(),
});

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const parsed = MarkSchema.safeParse(formFields(await request.formData()));
  if (!parsed.success || (!parsed.data.ids && !parsed.data.all)) {
    return data({ ok: false as const }, { status: 400, headers });
  }
  const { ids, school } = parsed.data;
  const marked = await markNotificationsRead(supabase, {
    ids,
    schoolId: school ?? null,
  });
  return data(
    { ok: !marked.error, marked: marked.data ?? 0 },
    { status: marked.error ? 400 : 200, headers },
  );
}
