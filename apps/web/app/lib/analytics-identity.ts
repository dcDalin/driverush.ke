/**
 * Ties PostHog's person to the account (owner, 2026-12-04: accounts are
 * required, so every learner can be one person across phones): `identify`
 * with the account id once the browser knows who is signed in, `reset` when
 * they sign out, so the next person on the phone starts anonymous. Only the
 * id: never an email or a name. Session replay and surveys run only while
 * someone is signed in (`posthog.ts` starts with both off).
 */
import * as React from "react";

import { useSession } from "./auth/session";
import { withPostHog } from "./posthog";

export function useAnalyticsIdentity() {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const signedOut = session.status === "signed-out";
  React.useEffect(() => {
    if (userId) {
      withPostHog((posthog) => {
        if (posthog.get_distinct_id() !== userId) posthog.identify(userId);
        if (posthog.config.disable_surveys)
          posthog.set_config({ disable_surveys: false });
        if (!posthog.sessionRecordingStarted()) posthog.startSessionRecording();
      });
    } else if (signedOut) {
      withPostHog((posthog) => {
        if (posthog.sessionRecordingStarted()) posthog.stopSessionRecording();
        if (!posthog.config.disable_surveys)
          posthog.set_config({ disable_surveys: true });
        if (posthog._isIdentified()) posthog.reset();
      });
    }
  }, [userId, signedOut]);
}
