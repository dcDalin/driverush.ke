/**
 * `/api/me/theory-progress`: the signed-in learner's theory lessons as the
 * database counts them (Gonasi's lesson progress, `getMyTheoryProgress`).
 * The course page and home take the higher of these and the phone's own
 * (`useTheoryProgress`), so a lesson played on another phone shows here
 * before its saved copy arrives. A resource route: no page of its own.
 *
 * It always answers: signed out, or the database out of reach, is an empty
 * list (the page keeps the phone's own count), never a 401 or an error,
 * which a fetcher would carry to the page.
 */
import { data } from "react-router";

import {
  getMyTheoryProgress,
  type LessonProgressRow,
} from "~/database/progress/theory";
import { getRequestClient } from "~/lib/auth/require.server";

import type { Route } from "./+types/me.theory-progress";

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  let lessons: LessonProgressRow[] = [];
  if (caller.signedIn) {
    try {
      lessons = await getMyTheoryProgress(supabase);
    } catch {
      // Out of reach: the phone's own count stands.
    }
  }
  return data({ lessons }, { headers });
}
