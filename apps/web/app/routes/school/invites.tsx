/**
 * `/school/:schoolId/invites` (owner, 2026-12-01): every invite the school
 * sent and where it stands: waiting (and when it expires), expired,
 * accepted, declined or withdrawn. Students' invites for anyone who runs
 * the school; the team's for the owner too. A waiting or expired invite is
 * sent again from here (the same intents as the Students and Team pages).
 */
import { data, type ShouldRevalidateFunctionArgs } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { INVITE_KEYS, StreamedInvites } from "~/components/school/invite-list";
import {
  listSchoolInvites,
  schoolInviteCounts,
} from "~/database/schools/invites";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { schoolAction } from "~/lib/school/action.server";
import { expectedInvites } from "~/lib/school/invites";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { inviteParams } from "~/schemas/school";

import type { Route } from "./+types/invites";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  const p = inviteParams(url.searchParams);
  let counts: Awaited<ReturnType<typeof schoolInviteCounts>>;
  try {
    // The frame: the counts (quick), for the filters' words and, in the
    // plain and status views, how many rows the page holds. The list
    // streams in behind them (owner, 2026-12-05).
    counts = await schoolInviteCounts(supabase, params.schoolId);
  } catch (error) {
    if (refused(error)) return data(null, { headers });
    throw error;
  }
  const list = stream(
    listSchoolInvites(supabase, params.schoolId, {
      status: p.status,
      kind: p.kind,
      search: p.q,
      page: p.page,
    }).then((read) => ({ ...read, page: Math.min(p.page, read.pages) })),
  );
  return data(
    { counts, list, expected: expectedInvites(counts, p), page: p.page },
    { headers },
  );
}

/** Not this school's to read (or not a school): the page shows nothing. */
const refused = (error: unknown) => {
  const code = (error as { code?: string }).code;
  return code === "42501" || code === "22023";
};

/**
 * How many invites match, when the counts say: every status (the plain
 * view) or one; with a search or "who" filter, only the list knows.
 */
export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

/** Its own filters re-read the list, and a send again (a tab switch reads nothing). */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.href === nextUrl.href)
    return defaultShouldRevalidate;
  return INVITE_KEYS.some(
    (key) => currentUrl.searchParams.get(key) !== nextUrl.searchParams.get(key),
  );
}

export default function SchoolInvites({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  return (
    <>
      <PageHeader
        title="Invites"
        description={
          d.canManage
            ? "Every invite you sent, to students and to your team, and where each stands."
            : "Every invite the school sent to students, and where each stands."
        }
      />
      {loaderData ? (
        <StreamedInvites
          seen="school-invites"
          counts={loaderData.counts}
          list={loaderData.list}
          expected={loaderData.expected}
          page={loaderData.page}
          branches={d.branches}
          team={d.canManage}
          canResend={{ student: true, team: d.canManage }}
          path={schoolPath(d.school.id, "invites")}
        />
      ) : null}
    </>
  );
}
