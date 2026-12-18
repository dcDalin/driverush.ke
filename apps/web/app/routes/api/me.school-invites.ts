/**
 * `/api/me/school-invites`: the signed-in learner's schools, for the account
 * menu's and the schools page's fetchers. GET lists the schools waiting for
 * them and the ones they are enrolled with; POST says no thanks to an invite
 * (`decline`) or leaves a school (`leave`). Joining is paying: the invite's
 * Join goes to `/pass?invite=` (owner, 2026-11-30). A resource route: no page
 * of its own.
 */
import { data } from "react-router";
import { z } from "zod";

import {
  declineSchoolInvite,
  leaveSchool,
  listMyEnrolments,
  listMySchoolInvites,
} from "~/database/learner/school-invites";
import { requireUser } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/me.school-invites";

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await requireUser(request);
  const [invites, enrolments] = await Promise.all([
    listMySchoolInvites(supabase),
    listMyEnrolments(supabase, caller.userId),
  ]);
  return data({ invites, enrolments }, { headers });
}

const AnswerSchema = z.object({
  intent: z.enum(["decline", "leave"]),
  linkId: IdSchema,
});

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const parsed = AnswerSchema.safeParse(formFields(await request.formData()));
  if (!parsed.success) {
    return data(
      {
        ok: false as const,
        message: "Something is missing. Reload and try again.",
      },
      { status: 400, headers },
    );
  }
  const { intent, linkId } = parsed.data;
  const result =
    intent === "decline"
      ? await declineSchoolInvite(supabase, linkId)
      : await leaveSchool(supabase, linkId);
  if (result.error)
    return data({ ok: false as const, message: result.error }, { headers });
  return data(
    {
      ok: true as const,
      message: {
        decline: "Declined.",
        leave:
          "You have left the school. It no longer sees your progress; your pass goes on until it ends.",
      }[intent],
    },
    { headers },
  );
}
