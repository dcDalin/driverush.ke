/**
 * A school's invite waiting for the signed-in learner (pay to join, owner
 * 2026-11-30): offers lead with that school's pass.
 */
import * as React from "react";
import { useFetcher } from "react-router";

import { useSession } from "~/lib/auth/session";
import type { loader as invitesLoader } from "~/routes/api/me.school-invites";

const INVITES_PATH = "/api/me/school-invites";

/**
 * The first school invite waiting for this learner, if any: the same
 * keyed fetcher as the account menu's schools (`my-school.tsx`), so it is
 * asked once.
 */
export function useSchoolInvite(): { id: string; school: string } | null {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : "guest";
  const list = useFetcher<typeof invitesLoader>({
    key: `school-invites:${userId}`,
  });
  const signedIn = session.status === "signed-in";
  React.useEffect(() => {
    if (signedIn && list.state === "idle" && !list.data)
      list.load(INVITES_PATH);
  }, [signedIn, list]);
  const first = signedIn ? list.data?.invites[0] : undefined;
  return first ? { id: first.id, school: first.school } : null;
}
