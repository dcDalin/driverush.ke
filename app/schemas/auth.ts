/** The account forms: sign in, sign up, codes and passwords. */
import { z } from "zod";

import {
  EmailSchema,
  NewPasswordSchema,
  OtpCodeSchema,
  PasswordSchema,
} from "./fields";

export const PasswordSignInSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});
export type PasswordSignInSchemaTypes = z.infer<typeof PasswordSignInSchema>;

export const SignUpSchema = z.object({
  email: EmailSchema,
  password: NewPasswordSchema,
});
export type SignUpSchemaTypes = z.infer<typeof SignUpSchema>;

export const VerifyEmailCodeSchema = z.object({ code: OtpCodeSchema });
export type VerifyEmailCodeSchemaTypes = z.infer<typeof VerifyEmailCodeSchema>;

export const PasswordResetRequestSchema = z.object({ email: EmailSchema });
export type PasswordResetRequestSchemaTypes = z.infer<
  typeof PasswordResetRequestSchema
>;

export const PasswordResetSchema = z.object({
  code: OtpCodeSchema,
  password: NewPasswordSchema,
});
export type PasswordResetSchemaTypes = z.infer<typeof PasswordResetSchema>;

// The account pages (owner, 2026-12-04: server actions on their own pages,
// in place of the sign-in sheet). Each carries where to go after (`next`,
// made safe by the action).
const Next = z.string().max(2048).optional();

export const SignInFormSchema = PasswordSignInSchema.extend({ next: Next });
export type SignInFormSchemaTypes = z.input<typeof SignInFormSchema>;

export const SignUpFormSchema = SignUpSchema.extend({ next: Next });
export type SignUpFormSchemaTypes = z.input<typeof SignUpFormSchema>;

export const ConfirmCodeFormSchema = VerifyEmailCodeSchema.extend({
  intent: z.literal("confirm"),
  next: Next,
});
export type ConfirmCodeFormSchemaTypes = z.input<typeof ConfirmCodeFormSchema>;

export const ForgotPasswordFormSchema = PasswordResetRequestSchema.extend({
  next: Next,
});
export type ForgotPasswordFormSchemaTypes = z.input<
  typeof ForgotPasswordFormSchema
>;

export const ResetPasswordFormSchema = PasswordResetSchema.extend({
  next: Next,
  // Staff with an authenticator (owner, 2026-12-06): its code, asked once
  // the emailed one has been taken ("two-step"), before the password is set.
  stage: z.enum(["code", "two-step"]).default("code"),
  authCode: z
    .string()
    .transform((value) => value.replace(/\D/g, ""))
    .pipe(z.string().length(6, "The code has 6 digits.").or(z.literal("")))
    .optional(),
});
export type ResetPasswordFormSchemaTypes = z.input<
  typeof ResetPasswordFormSchema
>;

/** Settings: a new password, with the one they have now. */
export const ChangePasswordSchema = z.object({
  intent: z.literal("password"),
  currentPassword: PasswordSchema,
  password: NewPasswordSchema,
});
export type ChangePasswordSchemaTypes = z.input<typeof ChangePasswordSchema>;

// Two-step sign-in for staff (owner, 2026-12-06): the authenticator's code,
// for the one being set up (`factorId`) or the one already there.
export const TwoStepFormSchema = VerifyEmailCodeSchema.extend({
  intent: z.literal("verify"),
  factorId: z.uuid().optional().or(z.literal("")),
  next: Next,
});
export type TwoStepFormSchemaTypes = z.input<typeof TwoStepFormSchema>;
