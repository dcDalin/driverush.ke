/**
 * The snapshot a learner page's client loader answers with (`snapshot.tsx`):
 * built from this phone, at once, with no request, so moving between the
 * learner's pages stays instant and works offline. `null` when this phone
 * has not synced an account yet: the loader then asks the server.
 */
import { keptEntitlement } from "~/lib/auth/entitlement";
import type { Settled } from "~/lib/stream";

import { PROGRESS_KEYS, PROGRESS_STORES, SYNCED_USER_KEY } from "./keys";
import type { LearnerSnapshot } from "./snapshot";

export function phoneSnapshot(): LearnerSnapshot | null {
  try {
    const userId = window.localStorage.getItem(SYNCED_USER_KEY);
    if (!userId) return null;
    const kept = keptEntitlement(userId);
    const stores: LearnerSnapshot["stores"] = {};
    for (const store of PROGRESS_STORES) {
      const value = window.localStorage.getItem(PROGRESS_KEYS[store]);
      if (value != null) stores[store] = value;
    }
    return {
      userId,
      from: "phone",
      entitlement: kept?.value ?? null,
      tracks: kept?.tracks ?? [],
      stores,
      theoryLessons: null,
      invites: null,
    };
  } catch {
    return null;
  }
}

type SnapshotData = {
  snapshot: Promise<Settled<LearnerSnapshot>> | Settled<LearnerSnapshot>;
};

/**
 * A learner page's `clientLoader`: the phone's snapshot when it has one,
 * otherwise the server's (`serverLoader`).
 */
export async function learnerClientLoader<T extends SnapshotData>(
  serverLoader: () => Promise<T>,
): Promise<T | SnapshotData> {
  const phone = phoneSnapshot();
  if (!phone) return serverLoader();
  // In hand, not a promise: the page draws it at once, no skeleton between.
  return { snapshot: { ok: true, value: phone } };
}
