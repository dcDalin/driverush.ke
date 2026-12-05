/**
 * `/school/:schoolId/invites` (owner, 2026-12-01): every invite the school
 * sent and where it stands: waiting (and when it expires), expired,
 * accepted, declined or withdrawn. Students' invites for anyone who runs
 * the school; the team's for the owner too. A waiting or expired invite is
 * sent again from here (the same intents as the Students and Team pages).
 */
import * as React from "react";
import {
  data,
  type ShouldRevalidateFunctionArgs,
  useLocation,
} from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  INVITE_KEYS,
  InviteFilters,
  InviteRows,
  InviteRowsSkeleton,
  INVITES_SECTION,
} from "~/components/school/invite-list";
import { Skeleton } from "~/components/ui/skeleton";
import {
  INVITES_PAGE_SIZE,
  listSchoolInvites,
  schoolInviteCounts,
} from "~/database/schools/invites";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { plural } from "~/lib/progress/format";
import { schoolAction } from "~/lib/school/action.server";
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
    { counts, list, expected: expectedTotal(counts, p), page: p.page },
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
function expectedTotal(
  counts: Partial<Record<string, number>>,
  p: ReturnType<typeof inviteParams>,
): number | null {
  if (p.kind !== "all" || p.q) return null;
  if (p.status === "all")
    return Object.values(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return counts[p.status] ?? 0;
}

type List = Awaited<ReturnType<typeof listSchoolInvites>> & { page: number };

/**
 * The lists read this visit, by address: a tab or a filter come back to
 * draws its last answer at once while the fresh one streams. In memory
 * only (students' emails never go to the phone's storage), and only in
 * the browser.
 */
const seen = new Map<string, List>();

function Remember({ at, list }: { at: string; list: List }) {
  React.useEffect(() => {
    seen.set(at, list);
  }, [at, list]);
  return null;
}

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
      {loaderData ? <InvitesBody d={d} loaderData={loaderData} /> : null}
    </>
  );
}

function InvitesBody({
  d,
  loaderData,
}: {
  d: ReturnType<typeof useSchool>;
  loaderData: NonNullable<Route.ComponentProps["loaderData"]>;
}) {
  const { pathname, search } = useLocation();
  const at = pathname + search;
  const path = schoolPath(d.school.id, "invites");
  const canResend = { student: true, team: d.canManage };
  const { expected, page } = loaderData;
  // The rows this page will hold, when the counts say.
  const rows =
    expected === null
      ? 5
      : Math.max(
          0,
          Math.min(
            INVITES_PAGE_SIZE,
            expected - (page - 1) * INVITES_PAGE_SIZE,
          ),
        );
  const known = seen.get(at);
  return (
    <section className={INVITES_SECTION}>
      <h2 className="sr-only">Invites</h2>
      <InviteFilters
        counts={loaderData.counts}
        team={d.canManage}
        summary={
          <Streamed
            resolve={loaderData.list}
            fallback={
              expected !== null ? (
                plural(expected, "invite")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(list) => plural(list.total, "invite")}
          </Streamed>
        }
      />
      <Streamed
        resolve={loaderData.list}
        fallback={
          known ? (
            <InviteRows
              invites={known.invites}
              total={known.total}
              page={known.page}
              branches={d.branches}
              canResend={canResend}
              path={path}
            />
          ) : (
            <InviteRowsSkeleton rows={rows} total={expected} page={page} />
          )
        }
      >
        {(list) => (
          <>
            <Remember at={at} list={list} />
            <InviteRows
              invites={list.invites}
              total={list.total}
              page={list.page}
              branches={d.branches}
              canResend={canResend}
              path={path}
            />
          </>
        )}
      </Streamed>
    </section>
  );
}
