/**
 * `/api/me/tracks`: the signed-in learner chooses which of their passes
 * (tracks) the app loads: its board progress, its livery, its pass (owner,
 * 2026-11-30). The browser then saves the old board, brings the new one
 * down and reloads (`~/lib/progress/sync`). A resource route: no page of
 * its own.
 */
import { data } from "react-router";

import { chooseTrack } from "~/database/learner/tracks";
import { requireUser } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { ChooseTrackSchema } from "~/schemas/learner";

import type { Route } from "./+types/me.tracks";

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const parsed = ChooseTrackSchema.safeParse(
    formFields(await request.formData()),
  );
  if (!parsed.success) {
    return data(
      {
        ok: false as const,
        message: "Something is missing. Reload and try again.",
      },
      { status: 400, headers },
    );
  }
  const result = await chooseTrack(supabase, parsed.data.trackId);
  if (result.error)
    return data({ ok: false as const, message: result.error }, { headers });
  return data({ ok: true as const }, { headers });
}
