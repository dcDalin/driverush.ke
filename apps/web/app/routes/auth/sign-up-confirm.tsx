/**
 * `/sign-up/confirm`: the 6-digit code from the confirmation email. The
 * address it went to is in the signed cookie the sign-up (or a sign-in of
 * an unconfirmed account) set; without it, back to sign up. A right code
 * confirms the email and signs the person in, then /welcome. "Send a new
 * code" is one tap.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { FieldError } from "@workspace/ui/components/ui/forms/common";
import {
  OtpField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import { data, Link, redirect, redirectDocument } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { AuthFrame } from "~/components/account/auth-frame";
import { resendSignUpCode, verifyEmailCode } from "~/database/auth/sign-in";
import {
  clearPendingEmail,
  nextAfterSignIn,
  readPendingEmail,
  sendSignedInOn,
} from "~/lib/auth/auth-flow.server";
import { safeNext } from "~/lib/auth/safe-next";
import { CODE_LENGTH } from "~/lib/auth/sign-in";
import { readFormIntent } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { ConfirmCodeFormSchema } from "~/schemas/auth";

import type { Route } from "./+types/sign-up-confirm";

export function meta() {
  return [
    { title: "Confirm your email | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  await sendSignedInOn(request, url);
  const email = await readPendingEmail(request);
  const next = safeNext(url.searchParams.get("next"));
  if (!email)
    throw redirect(
      next === "/" ? "/sign-up" : `/sign-up?next=${encodeURIComponent(next)}`,
    );
  return { email, next };
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await sendSignedInOn(
    request,
    new URL(request.url),
  );
  const email = await readPendingEmail(request);
  if (!email)
    return dataWithError(
      { ok: false as const },
      "Start again: sign up with your email.",
      {
        status: 400,
        headers,
      },
    );
  const formData = await request.formData();
  if (readFormIntent(formData) === "resend") {
    const sent = await resendSignUpCode(supabase, email);
    return sent.error
      ? dataWithError({ ok: false as const }, sent.error, {
          status: 400,
          headers,
        })
      : dataWithSuccess({ ok: true as const }, "A new code is on its way.", {
          headers,
        });
  }
  const { errors, data: values } = await validateForm(
    formData,
    ConfirmCodeFormSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  const result = await verifyEmailCode(supabase, email, values.code);
  if (result.error)
    return data(
      { ok: false as const, failure: result.error },
      { status: 400, headers },
    );
  await clearPendingEmail(headers);
  throw redirectDocument(await nextAfterSignIn(supabase, values.next), {
    headers,
  });
}

export default function SignUpConfirm({ loaderData }: Route.ComponentProps) {
  const { email, next } = loaderData;
  const { methods, fetcher, formRef, busy, formAction } = useServerForm({
    schema: ConfirmCodeFormSchema,
    key: "sign-up-confirm",
    defaultValues: { code: "", intent: "confirm" as const, next },
  });
  const resend = useInlineAction("sign-up-resend");
  const failure = (fetcher.data as { failure?: string } | undefined)?.failure;
  const query = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthFrame
      title={
        <>
          Confirm your <em>email</em>
        </>
      }
      lede={`We sent a ${CODE_LENGTH}-digit code to ${email}. It can take a minute; check spam too.`}
      footer={
        <>
          <Button asChild variant="quiet" size="sm" className="px-0">
            <Link to={`/sign-up${query}`}>Use a different email</Link>
          </Button>
          <Button
            type="button"
            variant="quiet-rush"
            size="sm"
            className="px-0"
            isLoading={resend.busy}
            disabled={busy}
            onClick={() => void resend.submit({ intent: "resend" })}
          >
            Send a new code
          </Button>
        </>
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
          <OtpField
            name="code"
            label="Code"
            length={CODE_LENGTH}
            disabled={busy}
            autoFocus
          />
          <Button
            type="submit"
            variant="rush"
            size="xl"
            className="mt-2"
            isLoading={busy}
          >
            Confirm and continue
          </Button>
          {failure && <FieldError>{failure}</FieldError>}
        </fetcher.Form>
      </ServerFormProvider>
    </AuthFrame>
  );
}
