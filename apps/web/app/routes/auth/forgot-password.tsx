/**
 * `/forgot-password`: the email gets a 6-digit code to set a new password
 * (`/reset-password`, the address kept in the signed cookie). The answer is
 * the same whether or not the email has an account.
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
import { sendPasswordReset } from "~/database/auth/sign-in";
import { setPendingEmail } from "~/lib/auth/auth-flow.server";
import { getRequestClient } from "~/lib/auth/require.server";
import { safeNext } from "~/lib/auth/safe-next";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { ForgotPasswordFormSchema } from "~/schemas/auth";

import type { Route } from "./+types/forgot-password";

export function meta() {
  return [
    { title: "Set a new password | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export function loader({ url }: Route.LoaderArgs) {
  return { next: safeNext(url.searchParams.get("next")) };
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const { errors, data: values } = await validateForm(
    await request.formData(),
    ForgotPasswordFormSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  const result = await sendPasswordReset(supabase, values.email);
  if (result.error)
    return data(
      { ok: false as const, failure: result.error },
      { status: 400, headers },
    );
  await setPendingEmail(headers, values.email);
  const next = safeNext(values.next);
  throw redirect(
    next === "/"
      ? "/reset-password"
      : `/reset-password?next=${encodeURIComponent(next)}`,
    { headers },
  );
}

export default function ForgotPassword({ loaderData }: Route.ComponentProps) {
  const { next } = loaderData;
  const { methods, fetcher, formRef, busy, formAction } = useServerForm({
    schema: ForgotPasswordFormSchema,
    key: "forgot-password",
    defaultValues: { email: "", next },
  });
  const failure = (fetcher.data as { failure?: string } | undefined)?.failure;
  const query = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthFrame
      title={
        <>
          Set a new <em>password</em>
        </>
      }
      lede="Type your email and we send you a code to set a new password."
      footer={
        <Button asChild variant="quiet" size="sm" className="px-0">
          <Link to={`/sign-in${query}`}>Back to sign in</Link>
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
          <InputField
            name="email"
            label="Email"
            disabled={busy}
            inputProps={{
              type: "email",
              inputMode: "email",
              autoComplete: "email",
              placeholder: "name@gmail.com",
              autoFocus: true,
            }}
          />
          <Button
            type="submit"
            variant="rush"
            size="xl"
            className="mt-2"
            isLoading={busy}
          >
            Email me a code
          </Button>
          {failure && <FieldError>{failure}</FieldError>}
        </fetcher.Form>
      </ServerFormProvider>
    </AuthFrame>
  );
}
