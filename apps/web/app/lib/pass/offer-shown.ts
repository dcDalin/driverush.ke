/**
 * A pass offer was shown (owner, 2026-12-03). Told twice: to PostHog
 * (`offer_shown`, with whether they are signed in), and as a learner event
 * (`offer_shown`, `app/lib/progress/events/`) the console's Growth page
 * counts offers by surface from, and which of them turned into a pass
 * within 7 days (`admin_conversion`). A guest's event is kept for the
 * visit and claimed if they sign up, as every event is.
 */
import { analytics } from "~/lib/analytics";
import { emitEvent } from "~/lib/progress/events/emit";

import type { OfferSurface } from "./offer";

export function noteOfferShown(args: {
  surface: OfferSurface;
  signed_in: boolean;
  /** A school's invite was offered first. */
  school?: boolean;
}) {
  analytics.offerShown(args);
  emitEvent("offer_shown", {
    payload: {
      surface: args.surface,
      ...(args.school === undefined ? {} : { school: args.school }),
    },
  });
}
