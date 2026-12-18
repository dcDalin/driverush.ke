/**
 * A school's invite waiting for the signed-in learner (pay to join, owner
 * 2026-11-30): offers lead with that school's pass.
 */
import * as React from "react";
import { useFetcher } from "react-router";

import { useSession } from "~/lib/auth/session";
import { useLearnerSnapshot } from "~/lib/progress/snapshot";
import type { loader as invitesLoader } from "~/routes/api/me.school-invites";

const INVITES_PATH = "/api/me/school-invites";

/**
 * The first school invite waiting for this learner, if any: the same
 * keyed fetcher as the account menu's schools (`my-school.tsx`), so it is
 * asked once.
 */
export function useSchoolInvite(): { id: string; school: string } | null {
  // A learner page's snapshot already has them (`~/lib/progress/snapshot`).
  const snap = useLearnerSnapshot();
  const fromSnap = snap?.invites ?? null;
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : "guest";
  const list = useFetcher<typeof invitesLoader>({
    key: `school-invites:${userId}`,
  });
  const signedIn = session.status === "signed-in";
  React.useEffect(() => {
    // Never offline: a fetcher's failed load would take the page down.
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (fromSnap === null && signedIn && list.state === "idle" && !list.data)
      list.load(INVITES_PATH);
  }, [fromSnap, signedIn, list]);
  const first = fromSnap
    ? fromSnap[0]
    : signedIn
      ? list.data?.invites[0]
      : undefined;
  return first ? { id: first.id, school: first.school } : null;
}
