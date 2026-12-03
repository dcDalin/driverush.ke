/**
 * `/account/settings` (owner, 2026-12-03): the name the leaderboards show
 * and the switch that hides the learner. The name's rule is the database's
 * (`private.valid_display_name`), mirrored in app/lib/leaderboard/display-name.ts.
 * An empty name goes back to the default ("Mark K.").
 */
import { z } from "zod";

import {
  DISPLAY_NAME_MAX,
  displayNameProblem,
  normaliseDisplayName,
} from "~/lib/leaderboard/display-name";

export const DisplayNameSchema = z
  .string()
  .max(200, "At most 40 characters.")
  .transform(normaliseDisplayName)
  .superRefine((name, ctx) => {
    if (name === "") return;
    const problem = displayNameProblem(name);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const LeaderboardNameSchema = z.object({
  intent: z.literal("set-name"),
  displayName: DisplayNameSchema,
});
export type LeaderboardNameSchemaTypes = z.input<typeof LeaderboardNameSchema>;

export const LeaderboardVisibleSchema = z.object({
  intent: z.literal("set-visible"),
  visible: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export { DISPLAY_NAME_MAX };
