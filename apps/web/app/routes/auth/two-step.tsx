/**
 * `/sign-in/two-step` (owner, 2026-12-06): the second step DriveRush staff
 * take after a password or Google, a 6-digit code from an authenticator
 * app (Google Authenticator, Microsoft Authenticator, 1Password...). A
 * staff role counts only once it is given (`private.signed_in_for_staff`).
 * The first time, the page sets the app up: "Set up" shows a QR code (and
 * its secret as text), and the first code from the app finishes it. Anyone
 * without a staff role, or already through, goes straight on to `next`.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { FieldError } from "@workspace/ui/components/ui/forms/common";
import {
  OtpField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import {
  data,
  Link,
  redirect,
  redirectDocument,
  useFetcher,
} from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { AuthFrame } from "~/components/account/auth-frame";
import { holdsStaffRole } from "~/database/auth/held-role";
import {
  type Enrolment,
  startEnrolment,
  twoStepState,
  verifyTwoStep,
} from "~/database/auth/two-step";
import { afterSignIn, nextAfterSignIn } from "~/lib/auth/auth-flow.server";
import { signInHref } from "~/lib/auth/hrefs";
import { forgetMe } from "~/lib/auth/me-cookie.server";
import {
  getRequestClient,
  type RequestContext,
} from "~/lib/auth/require.server";
import { safeNext } from "~/lib/auth/safe-next";
import { CODE_LENGTH } from "~/lib/auth/sign-in";
import { readFormIntent } from "~/lib/forms/form-intent";
import { dataWithError } from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { TwoStepFormSchema } from "~/schemas/auth";

import type { Route } from "./+types/two-step";

export function meta() {
  return [
    { title: "Your code | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

const ENROL_KEY = "two-step-enrol";

/** Signed in, staff, and still to give the code; anyone else moves on. */
async function stepFor(context: RequestContext, next: string) {
  const { caller, supabase, headers } = context;
  if (!caller.signedIn) throw redirect(signInHref(next), { headers });
  if (!(await holdsStaffRole(supabase, caller.userId)))
    throw redirect(afterSignIn(next), { headers });
  const state = await twoStepState(supabase);
  if (state === "done") throw redirect(afterSignIn(next), { headers });
  return state;
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const next = safeNext(url.searchParams.get("next"));
  const state = await stepFor(context, next);
  return data({ state, next }, { headers: context.headers });
}

export async function action({ request }: Route.ActionArgs) {
  const context = await getRequestClient(request);
  const { supabase, headers } = context;
  const url = new URL(request.url);
  const formData = await request.formData();
  const state = await stepFor(
    context,
    safeNext(String(formData.get("next") ?? url.searchParams.get("next"))),
  );
  if (readFormIntent(formData) === "enrol") {
    if (state !== "enrol")
      return dataWithError(
        { ok: false as const },
        "Your authenticator is set up already.",
        { status: 400, headers },
      );
    const started = await startEnrolment(supabase);
    return started.error
      ? dataWithError({ ok: false as const }, started.error, {
          status: 400,
          headers,
        })
      : data({ ok: true as const, enrolment: started.data }, { headers });
  }
  const { errors, data: values } = await validateForm(
    formData,
    TwoStepFormSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  const verified = await verifyTwoStep(
    supabase,
    values.code,
    values.factorId || null,
  );
  if (verified.error)
    return data(
      { ok: false as const, failure: verified.error },
      { status: 400, headers },
    );
  // The role now counts: the profile kept in the gate's cookie is read again.
  forgetMe(headers);
  throw redirectDocument(await nextAfterSignIn(supabase, values.next), {
    headers,
  });
}

export default function TwoStep({ loaderData }: Route.ComponentProps) {
  const { state, next } = loaderData;
  const enrolFetcher = useFetcher<typeof action>({ key: ENROL_KEY });
  const enrol = useInlineAction(ENROL_KEY);
  const enrolment =
    enrolFetcher.data && "enrolment" in enrolFetcher.data
      ? (enrolFetcher.data.enrolment as Enrolment)
      : null;

  if (state === "sign-in-again") {
    return (
      <AuthFrame
        title={
          <>
            Sign in <em>again</em>
          </>
        }
        lede="This visit started with an emailed code. DriveRush staff sign in with Google or a password, then a code from their authenticator app."
      >
        <Button asChild variant="rush" size="xl">
          <Link to={signInHref(next)}>Sign in</Link>
        </Button>
      </AuthFrame>
    );
  }

  if (state === "enrol" && !enrolment) {
    return (
      <AuthFrame
        title={
          <>
            Set up <em>two-step</em> sign-in
          </>
        }
        lede="DriveRush staff give a code from an authenticator app after their password, so nobody else can open the console with it. Set it up once; it takes a minute."
      >
        <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-[15px] text-ink-2">
          <li>
            Install an authenticator app on your phone: Google Authenticator,
            Microsoft Authenticator or 1Password.
          </li>
          <li>Tap Set up, then scan the code it shows with the app.</li>
          <li>Type the 6-digit code the app gives you.</li>
        </ol>
        <Button
          type="button"
          variant="rush"
          size="xl"
          className="mt-4"
          isLoading={enrol.busy}
          onClick={() => void enrol.submit({ intent: "enrol", next })}
        >
          Set up
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={
        enrolment ? (
          <>
            Scan, then <em>type the code</em>
          </>
        ) : (
          <>
            Your <em>code</em>
          </>
        )
      }
      lede={
        enrolment
          ? "Scan this with your authenticator app, then type the 6-digit code it shows for DriveRush."
          : "Open your authenticator app and type the 6-digit code it shows for DriveRush."
      }
    >
      {enrolment ? <EnrolmentCode enrolment={enrolment} /> : null}
      <CodeForm next={next} factorId={enrolment?.factorId ?? ""} />
    </AuthFrame>
  );
}

/** The QR code to scan, and its secret to type when the camera will not do. */
function EnrolmentCode({ enrolment }: { enrolment: Enrolment }) {
  return (
    <div className="mb-4 flex flex-col items-center gap-3">
      <img
        src={enrolment.qrCode}
        alt="QR code to scan with your authenticator app"
        width={192}
        height={192}
        className="rounded-xl bg-white p-2"
      />
      <p className="m-0 text-center text-[13px] text-ink-3">
        No camera? Type this key in the app instead:
      </p>
      <code
        data-two-step-secret
        className="bg-surface-2 rounded-lg px-3 py-2 font-mono text-[14px] tracking-wider break-all text-ink select-all"
      >
        {enrolment.secret}
      </code>
    </div>
  );
}

function CodeForm({ next, factorId }: { next: string; factorId: string }) {
  const { methods, fetcher, formRef, busy, formAction } = useServerForm({
    schema: TwoStepFormSchema,
    key: "two-step",
    defaultValues: { code: "", intent: "verify" as const, factorId, next },
  });
  const failure = (fetcher.data as { failure?: string } | undefined)?.failure;
  return (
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
          Continue
        </Button>
        {failure && <FieldError>{failure}</FieldError>}
      </fetcher.Form>
    </ServerFormProvider>
  );
}
