/**
 * `/sign-in` (owner, 2026-12-04: accounts are required). Google first when
 * this build has it (`VITE_AUTH_GOOGLE=on`), then email and password. An
 * account whose email was never confirmed gets a new code and goes to the
 * code page. Signed in, the whole page loads again at `next` (the browser's
 * Supabase client then reads the new session), and the wall sends a new
 * account to /welcome first.
 */
import { data, Link, redirect, redirectDocument } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { AuthFrame } from "~/components/account/auth-frame";
import { GoogleButton } from "~/components/account/google-button";
import { Button } from "~/components/ui/button";
import { FieldError } from "~/components/ui/forms/common";
import { InputField, ServerFormProvider } from "~/components/ui/forms/server";
import {
  EMAIL_NOT_CONFIRMED,
  resendSignUpCode,
  signInWithPassword,
} from "~/database/auth/sign-in";
import {
  nextAfterSignIn,
  sendSignedInOn,
  setPendingEmail,
} from "~/lib/auth/auth-flow.server";
import { safeNext } from "~/lib/auth/safe-next";
import { googleEnabled } from "~/lib/auth/sign-in";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { SignInFormSchema } from "~/schemas/auth";

import type { Route } from "./+types/sign-in";

export function meta() {
  return [
    { title: "Sign in | DriveRush" },
    {
      name: "description",
      content:
        "Sign in to DriveRush to practise the Model Town Board, road signs and theory.",
    },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  await sendSignedInOn(request, url);
  return {
    next: safeNext(url.searchParams.get("next")),
    google: googleEnabled(),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await sendSignedInOn(
    request,
    new URL(request.url),
  );
  const { errors, data: values } = await validateForm(
    await request.formData(),
    SignInFormSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  const result = await signInWithPassword(
    supabase,
    values.email,
    values.password,
  );
  if (result.error === EMAIL_NOT_CONFIRMED) {
    // The account was made but its code never typed: a new one, then the code page.
    await resendSignUpCode(supabase, values.email);
    await setPendingEmail(headers, values.email);
    const next = safeNext(values.next);
    throw redirect(
      next === "/"
        ? "/sign-up/confirm"
        : `/sign-up/confirm?next=${encodeURIComponent(next)}`,
      { headers },
    );
  }
  if (result.error)
    return data(
      { ok: false as const, failure: result.error },
      { status: 400, headers },
    );
  throw redirectDocument(await nextAfterSignIn(supabase, values.next), {
    headers,
  });
}

export default function SignIn({ loaderData }: Route.ComponentProps) {
  const { next, google } = loaderData;
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: SignInFormSchema,
    key: "sign-in",
    defaultValues: { email: "", password: "", next },
  });
  const failure = (fetcher.data as { failure?: string } | undefined)?.failure;
  const query = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthFrame
      title={
        <>
          Welcome <em>back</em>
        </>
      }
      lede={
        google
          ? "Use your Google account, or your email and password."
          : "Use your email and password."
      }
      footer={
        <>
          <Button asChild variant="quiet-rush" size="sm" className="px-0">
            <Link to={`/sign-up${query}`}>Create an account</Link>
          </Button>
          <Button asChild variant="quiet" size="sm" className="px-0">
            <Link to={`/forgot-password${query}`}>Forgot your password?</Link>
          </Button>
        </>
      }
    >
      {google && <GoogleButton next={next} disabled={busy} />}
      <ServerFormProvider methods={methods}>
        <fetcher.Form
          ref={formRef}
          method="post"
          onSubmit={methods.handleSubmit}
          noValidate
          className="flex flex-col gap-3"
        >
          <HoneypotInputs />
          <InputField
            name="email"
            label="Email"
            disabled={busy}
            inputProps={{
              type: "email",
              inputMode: "email",
              autoComplete: "email",
              placeholder: "name@gmail.com",
              autoFocus: !google,
            }}
          />
          <InputField
            name="password"
            label="Password"
            disabled={busy}
            inputProps={{ type: "password", autoComplete: "current-password" }}
          />
          <Button
            type="submit"
            variant={google ? "paper" : "rush"}
            size="xl"
            className="mt-2"
            isLoading={busy}
          >
            Sign in
          </Button>
          {failure && <FieldError>{failure}</FieldError>}
        </fetcher.Form>
      </ServerFormProvider>
    </AuthFrame>
  );
}
