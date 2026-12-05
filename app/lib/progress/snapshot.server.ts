/**
 * The learner's snapshot, read on the server (owner, 2026-12-05: fast first
 * loads; the client half and the rules: `snapshot.tsx`). Five reads at once,
 * streamed to the page as one (`stream()`): their pass and tracks, every
 * store's saved progress for the tracks the app loads, theory's lessons as
 * the database counts them, and any school invite waiting.
 *
 * Read once per request, under the sign-in wall (`signedInOf`).
 */
import { getMyEntitlement } from "~/database/entitlement/get-my-entitlement";
import { listMySchoolInvites } from "~/database/learner/school-invites";
import { listMyTracks } from "~/database/learner/tracks";
import { listMyProgress } from "~/database/progress/progress";
import { getMyTheoryProgress } from "~/database/progress/theory";
import type { SignedIn } from "~/lib/auth/require.server";
import { oncePerRequest } from "~/lib/server/once-per-request";
import { type Settled, stream } from "~/lib/stream";

import { isTrackStore, PROGRESS_STORES, type ProgressStore } from "./keys";
import type { LearnerSnapshot } from "./snapshot";
import { fromRow } from "./sync-plan";

async function readSnapshot({
  supabase,
  caller,
}: SignedIn): Promise<LearnerSnapshot> {
  const [entitlement, tracks, rows, theory, invites] = await Promise.all([
    getMyEntitlement(supabase),
    listMyTracks(supabase),
    listMyProgress(supabase),
    // Theory's count and an invite only add to the page: never its failure.
    getMyTheoryProgress(supabase).catch(() => null),
    listMySchoolInvites(supabase).catch(() => []),
  ]);
  const own = entitlement?.own_track_id ?? null;
  const chosen = entitlement?.chosen_track_id ?? own;
  const stores: Partial<Record<ProgressStore, string>> = {};
  for (const row of rows) {
    const store = row.store as ProgressStore;
    if (!PROGRESS_STORES.includes(store)) continue;
    if (row.trackId !== (isTrackStore(store) ? chosen : own)) continue;
    const value = fromRow(row.data);
    if (value != null) stores[store] = value;
  }
  return {
    userId: caller.userId,
    from: "account",
    entitlement,
    tracks,
    stores,
    theoryLessons: theory,
    invites: invites.map((i) => ({ id: i.id, school: i.school })),
  };
}

/** The snapshot, started now and streamed (one read per request). */
export function learnerSnapshot(
  request: Request,
  signedIn: SignedIn,
): Promise<Settled<LearnerSnapshot>> {
  return oncePerRequest(request, "learner-snapshot", () =>
    stream(readSnapshot(signedIn)),
  );
}
