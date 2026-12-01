/**
 * `/console/schools/:schoolId/invites` (owner, 2026-12-01): every invite the
 * school sent, to students and to its team, and where each stands, for
 * DriveRush staff. Read only: staff never act on students, and team
 * invites are sent again from the Team tab.
 */
import { data, type ShouldRevalidateFunctionArgs } from "react-router";

import { Section } from "~/components/console/shell";
import { INVITE_KEYS, InviteList } from "~/components/school/invite-list";
import {
  listSchoolInvites,
  schoolInviteCounts,
} from "~/database/schools/invites";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { useSchool } from "~/lib/school/use-school";
import { inviteParams } from "~/schemas/school";

import type { Route } from "./+types/school-invites";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const p = inviteParams(url.searchParams);
  const [list, counts] = await Promise.all([
    listSchoolInvites(supabase, params.schoolId, {
      status: p.status,
      kind: p.kind,
      search: p.q,
      page: p.page,
    }),
    schoolInviteCounts(supabase, params.schoolId),
  ]);
  return data(
    { ...list, counts, page: Math.min(p.page, list.pages) },
    { headers },
  );
}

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

export default function ConsoleSchoolInvites({
  loaderData,
}: Route.ComponentProps) {
  const d = useSchool();
  if ("gated" in loaderData) return null;
  return (
    <Section
      title="Invites"
      description="Every invite the school sent and where each stands. Read only."
    >
      <InviteList
        invites={loaderData.invites}
        total={loaderData.total}
        page={loaderData.page}
        counts={loaderData.counts}
        branches={d.branches}
        team
        canResend={{ student: false, team: false }}
        path={`/console/schools/${d.school.id}/invites`}
      />
    </Section>
  );
}
