/**
 * `/reset-password`: the code from the email and a new password, in one
 * step. The code opens a session (an emailed-code one, which never carries a
 * staff role), the password is set, then the person signs in again with it
 * so the session is a password one (staff keep their console). Staff with
 * an authenticator (owner, 2026-12-06) are then asked its code before the
 * password can be set, and it is given for the new session too. Then the
 * whole page loads at `next`.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { FieldError } from "@workspace/ui/components/ui/forms/common";
import {
  InputField,
  OtpField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import * as React from "react";
import { data, Link, redirect, redirectDocument } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { AuthFrame } from "~/components/account/auth-frame";
import {
  NEEDS_TWO_STEP,
  setPassword,
  signInWithPassword,
  verifyResetCode,
} from "~/database/auth/sign-in";
import { verifyTwoStep } from "~/database/auth/two-step";
import {
  clearPendingEmail,
  nextAfterSignIn,
  readPendingEmail,
} from "~/lib/auth/auth-flow.server";
import { getRequestClient } from "~/lib/auth/require.server";
import { safeNext } from "~/lib/auth/safe-next";
import { CODE_LENGTH, PASSWORD_RULE } from "~/lib/auth/sign-in";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { ResetPasswordFormSchema } from "~/schemas/auth";

import type { Route } from "./+types/reset-password";

export function meta() {
  return [
    { title: "Set a new password | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const email = await readPendingEmail(request);
  const next = safeNext(url.searchParams.get("next"));
  if (!email)
    throw redirect(
      next === "/"
        ? "/forgot-password"
        : `/forgot-password?next=${encodeURIComponent(next)}`,
    );
  return { email, next };
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const email = await readPendingEmail(request);
  if (!email)
    return data(
      { ok: false as const, failure: "Start again: ask for a new code." },
      { status: 400, headers },
    );
  const { errors, data: values } = await validateForm(
    await request.formData(),
    ResetPasswordFormSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  // Staff with an authenticator, on the second go: the emailed code opened
  // the session already; their authenticator's code lifts it so the
  // password can be set (Supabase asks for it, `insufficient_aal`).
  if (values.stage === "two-step") {
    if (!caller.signedIn || !values.authCode)
      return data(
        { ok: false as const, twoStep: true, failure: NEEDS_TWO_STEP },
        { status: 400, headers },
      );
    const lifted = await verifyTwoStep(supabase, values.authCode);
    if (lifted.error)
      return data(
        { ok: false as const, twoStep: true, failure: lifted.error },
        { status: 400, headers },
      );
  } else {
    // Always the code, even for someone signed in: a phone left open is not
    // a way to change its password. The new password was checked against the
    // server's rule above, so a code is seldom spent on a refused one.
    const verified = await verifyResetCode(supabase, email, values.code);
    if (verified.error)
      return data(
        { ok: false as const, failure: verified.error },
        { status: 400, headers },
      );
  }
  const set = await setPassword(supabase, values.password);
  if (set.error)
    return data(
      {
        ok: false as const,
        twoStep: set.error === NEEDS_TWO_STEP,
        failure: set.error,
      },
      { status: 400, headers },
    );
  await signInWithPassword(supabase, email, values.password);
  // The new password session gives the same authenticator code again, so
  // staff are not asked twice (a code that ran out leaves them at the
  // two-step page instead).
  if (values.authCode) await verifyTwoStep(supabase, values.authCode);
  await clearPendingEmail(headers);
  throw redirectDocument(await nextAfterSignIn(supabase, values.next), {
    headers,
  });
}

export default function ResetPassword({ loaderData }: Route.ComponentProps) {
  const { email, next } = loaderData;
  const { methods, fetcher, formRef, busy, formAction } = useServerForm({
    schema: ResetPasswordFormSchema,
    key: "reset-password",
    defaultValues: {
      code: "",
      password: "",
      next,
      stage: "code" as const,
      authCode: "",
    },
  });
  const answer = fetcher.data as
    { failure?: string; twoStep?: boolean } | undefined;
  const failure = answer?.failure;
  // Staff with an authenticator: once asked, its code stays asked.
  const [twoStep, setTwoStep] = React.useState(false);
  React.useEffect(() => {
    if (answer?.twoStep && !twoStep) {
      setTwoStep(true);
      methods.setValue("stage", "two-step");
    }
  }, [answer?.twoStep, twoStep, methods]);
  const query = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthFrame
      title={
        <>
          Set a new <em>password</em>
        </>
      }
      lede={
        twoStep
          ? "Your account has two-step sign-in: type the code from your authenticator app, then your new password is set."
          : `We sent a ${CODE_LENGTH}-digit code to ${email}. If none comes, that email has no account yet.`
      }
      footer={
        <Button asChild variant="quiet" size="sm" className="px-0">
          <Link to={`/forgot-password${query}`}>Use a different email</Link>
        </Button>
      }
    >
      <ServerFormProvider methods={methods}>
        <fetcher.Form
          ref={formRef}
          method="post"
          action={formAction}
          onSubmit={methods.handleSubmit}
          noValidate
          className="flex flex-col gap-3"
        >
          <HoneypotInputs />
          {twoStep ? (
            <OtpField
              name="authCode"
              label="Code from your authenticator app"
              length={CODE_LENGTH}
              disabled={busy}
              autoFocus
            />
          ) : (
            <OtpField
              name="code"
              label="Code"
              length={CODE_LENGTH}
              disabled={busy}
              autoFocus
            />
          )}
          <InputField
            name="password"
            label="New password"
            description={PASSWORD_RULE}
            disabled={busy}
            inputProps={{ type: "password", autoComplete: "new-password" }}
          />
          <Button
            type="submit"
            variant="rush"
            size="xl"
            className="mt-2"
            isLoading={busy}
          >
            Set password and sign in
          </Button>
          {failure && <FieldError>{failure}</FieldError>}
        </fetcher.Form>
      </ServerFormProvider>
    </AuthFrame>
  );
}
