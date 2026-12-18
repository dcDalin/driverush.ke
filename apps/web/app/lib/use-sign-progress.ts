import * as React from "react";

import type { TRAINER_STORAGE_KEYS } from "./pelican-progress";
import { parsePersistedProgress, type SignProgress } from "./pelican-progress";
import { useStoreString } from "./progress/snapshot";

/**
 * Saved progress for both trainers, read-only, for pages outside the trainers
 * (home, the signs hub). Reads the persisted keys rather than the stores, which
 * would hydrate from localStorage at import. `null` on the server and during
 * hydration, so saved progress can't cause a mismatch.
 */
export function useSignProgress(): Record<
  keyof typeof TRAINER_STORAGE_KEYS,
  SignProgress
> | null {
  const pelican = useStoreString("pelican");
  const threeD = useStoreString("signs3d");
  return React.useMemo(() => {
    if (pelican == null || threeD == null) return null;
    return {
      pelican: parsePersistedProgress(pelican || null),
      "3d": parsePersistedProgress(threeD || null),
    };
  }, [pelican, threeD]);
}
