/**
 * `/sign-up` (owner, 2026-12-04: accounts are required). Google first when
 * this build has it, else an email and a password; the email gets a 6-digit
 * code and the person goes on to type it (`/sign-up/confirm`, the address
 * kept in a short-lived signed cookie, never the URL). Then /welcome asks
 * their name, a username and public or private.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { FieldError } from "@workspace/ui/components/ui/forms/common";
import {
  InputField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import { data, Link, redirect } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { AuthFrame } from "~/components/account/auth-frame";
import { GoogleButton } from "~/components/account/google-button";
import { signUpWithPassword } from "~/database/auth/sign-in";
import { analytics } from "~/lib/analytics";
import { sendSignedInOn, setPendingEmail } from "~/lib/auth/auth-flow.server";
import { safeNext } from "~/lib/auth/safe-next";
import { PASSWORD_RULE } from "~/lib/auth/sign-in";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { SignUpFormSchema } from "~/schemas/auth";

import type { Route } from "./+types/sign-up";

export function meta() {
  return [
    { title: "Create your account | DriveRush" },
    {
      name: "description",
      content:
        "Create a free DriveRush account to practise the Model Town Board, road signs and theory.",
    },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  await sendSignedInOn(request, url);
  return {
    next: safeNext(url.searchParams.get("next")),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await sendSignedInOn(
    request,
    new URL(request.url),
  );
  const { errors, data: values } = await validateForm(
    await request.formData(),
    SignUpFormSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  const result = await signUpWithPassword(
    supabase,
    values.email,
    values.password,
  );
  if (result.error)
    return data(
      { ok: false as const, failure: result.error },
      { status: 400, headers },
    );
  await setPendingEmail(headers, values.email);
  const next = safeNext(values.next);
  throw redirect(
    next === "/"
      ? "/sign-up/confirm"
      : `/sign-up/confirm?next=${encodeURIComponent(next)}`,
    { headers },
  );
}

export default function SignUp({ loaderData }: Route.ComponentProps) {
  const { next } = loaderData;
  const { methods, fetcher, formRef, busy, formAction } = useServerForm({
    schema: SignUpFormSchema,
    key: "sign-up",
    defaultValues: { email: "", password: "", next },
  });
  const failure = (fetcher.data as { failure?: string } | undefined)?.failure;
  const query = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthFrame
      title={
        <>
          Create your <em>account</em>
        </>
      }
      lede="Free to start. Your progress stays with you on any phone."
      footer={
        <Button asChild variant="quiet-rush" size="sm" className="px-0">
          <Link to={`/sign-in${query}`}>I already have an account</Link>
        </Button>
      }
    >
      <GoogleButton next={next} disabled={busy} />
      <ServerFormProvider methods={methods}>
        <fetcher.Form
          ref={formRef}
          method="post"
          action={formAction}
          onSubmit={(event) => {
            analytics.signUpSubmitted({ next });
            return methods.handleSubmit(event);
          }}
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
            }}
          />
          <InputField
            name="password"
            label="Password"
            description={PASSWORD_RULE}
            disabled={busy}
            inputProps={{ type: "password", autoComplete: "new-password" }}
          />
          <Button
            type="submit"
            variant="paper"
            size="xl"
            className="mt-2"
            isLoading={busy}
          >
            Create account
          </Button>
          {failure && <FieldError>{failure}</FieldError>}
        </fetcher.Form>
      </ServerFormProvider>
      <p className="m-0 text-center text-[13px] leading-relaxed text-pretty text-ink-3">
        By making an account you agree to our{" "}
        <Link to="/terms" className="underline underline-offset-4">
          Terms
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="underline underline-offset-4">
          Privacy
        </Link>
        .
      </p>
    </AuthFrame>
  );
}
