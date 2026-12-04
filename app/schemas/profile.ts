/**
 * The profile's forms (owner, 2026-12-04): onboarding (`/welcome`) and the
 * settings' profile card. Checked by the same rules as the database
 * (`~/lib/profile/username`).
 */
import { z } from "zod";

import {
  fullNameProblem,
  normalizeUsername,
  tidyName,
  usernameProblem,
} from "~/lib/profile/username";

export const FullNameSchema = z
  .string()
  .transform(tidyName)
  .superRefine((name, ctx) => {
    const problem = fullNameProblem(name);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const UsernameSchema = z
  .string()
  .transform(normalizeUsername)
  .superRefine((name, ctx) => {
    const problem = usernameProblem(name);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const ProfileSchema = z.object({
  fullName: FullNameSchema,
  username: UsernameSchema,
  /** A private profile is masked to other learners (owner, 2026-12-04). */
  isPrivate: z.boolean().default(false),
});
export type ProfileSchemaTypes = z.input<typeof ProfileSchema>;

/** Onboarding: the same three, and where to go after. */
export const OnboardingSchema = ProfileSchema.extend({
  next: z.string().optional(),
});
export type OnboardingSchemaTypes = z.input<typeof OnboardingSchema>;

/** Settings: the profile card posts with an intent. */
export const ProfileSettingsSchema = ProfileSchema.extend({
  intent: z.literal("profile"),
});
export type ProfileSettingsSchemaTypes = z.input<typeof ProfileSettingsSchema>;
