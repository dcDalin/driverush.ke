/**
 * `/api/me/school-invites`: the signed-in learner's schools, for the account
 * menu's and the schools page's fetchers. GET lists the schools waiting for
 * them and their current one; POST answers an invite (`join`, `decline`) or
 * leaves the current school (`leave`). A resource route: no page of its own.
 */
import { data } from "react-router";
import { z } from "zod";

import {
  acceptSchoolInvite,
  declineSchoolInvite,
  getMyCurrentSchool,
  leaveSchool,
  listMySchoolInvites,
} from "~/database/learner/school-invites";
import { requireUser } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/me.school-invites";

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await requireUser(request);
  const [invites, current] = await Promise.all([
    listMySchoolInvites(supabase),
    getMyCurrentSchool(supabase, caller.userId),
  ]);
  return data({ invites, current }, { headers });
}

const AnswerSchema = z.object({
  intent: z.enum(["join", "decline", "leave"]),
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
    intent === "join"
      ? await acceptSchoolInvite(supabase, linkId)
      : intent === "decline"
        ? await declineSchoolInvite(supabase, linkId)
        : await leaveSchool(supabase, linkId);
  if (result.error)
    return data({ ok: false as const, message: result.error }, { headers });
  return data(
    {
      ok: true as const,
      message: {
        join: "You are now with this school for a month.",
        decline: "Declined.",
        leave:
          "You have left the school. Your own pass, if you have one, goes on.",
      }[intent],
    },
    { headers },
  );
}
