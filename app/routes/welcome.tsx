/**
 * `/welcome` (owner, 2026-12-04): right after signing up, before anything
 * else, a new account picks its name (Google's is filled in), a username
 * (one is suggested) and whether its profile is private. Every product page
 * waits for it (the wall sends a new account here with `next`). Once done,
 * on to `next` (the page they wanted) or their home. Someone already
 * onboarded who comes here goes straight on.
 */
import { data, redirect, redirectDocument } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { AuthFrame } from "~/components/account/auth-frame";
import { UsernameField } from "~/components/account/username-field";
import { Button } from "~/components/ui/button";
import {
  InputField,
  ServerFormProvider,
  SwitchField,
} from "~/components/ui/forms/server";
import { recordAcquisition } from "~/database/learner/acquisition";
import {
  completeOnboarding,
  syncSessionName,
} from "~/database/profiles/profile";
import { getMyReferrals } from "~/database/referrals/referrals";
import {
  CLEAR_ACQUISITION_COOKIE,
  firstTouchFromCookies,
} from "~/lib/acquisition";
import { adEvent } from "~/lib/ad-pixels";
import { analytics } from "~/lib/analytics";
import { afterSignIn } from "~/lib/auth/auth-flow.server";
import { readSignedIn } from "~/lib/auth/gate.server";
import { forgetMe } from "~/lib/auth/me-cookie.server";
import { privatePage } from "~/lib/auth/private-page.server";
import { safeNext } from "~/lib/auth/safe-next";
import { originOf, welcomeLearner } from "~/lib/email/notify.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { suggestUsername } from "~/lib/profile/username";
import { afterResponse } from "~/lib/server/after-response.server";
import { OnboardingSchema } from "~/schemas/profile";

import type { Route } from "./+types/welcome";

export const middleware: Route.MiddlewareFunction[] = [privatePage];

export function meta() {
  return [
    { title: "Welcome | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const { profile, headers } = await readSignedIn(request, url, {
    onboarding: false,
  });
  const next = safeNext(url.searchParams.get("next"));
  if (profile.onboarded) throw redirect(afterSignIn(next));
  return data(
    {
      next,
      fullName: profile.fullName ?? "",
      suggestion: suggestUsername(profile.fullName || profile.email || ""),
    },
    { headers },
  );
}

export async function action({ request, url }: Route.ActionArgs) {
  const { supabase, headers, profile } = await readSignedIn(request, url, {
    onboarding: false,
  });
  const { errors, data: values } = await validateForm(
    await request.formData(),
    OnboardingSchema,
  );
  if (errors)
    return data({ ok: false as const, errors }, { status: 400, headers });
  const result = await completeOnboarding(supabase, values);
  if (result.error) {
    // A name someone took meanwhile goes back to its field.
    const field = /username/i.test(result.error) ? "username" : "fullName";
    return data(
      { ok: false as const, errors: { [field]: { message: result.error } } },
      { status: 400, headers },
    );
  }
  await syncSessionName(supabase, values);
  // The ad or campaign that first brought them, kept on the phone until now
  // (owner, 2026-12-06). Saved once; a failure never stops the welcome.
  const touch = firstTouchFromCookies(request.headers.get("Cookie"));
  if (touch) {
    await recordAcquisition(supabase, touch);
    headers.append("Set-Cookie", CLEAR_ACQUISITION_COOKIE);
  }
  // The welcome email, once (complete_onboarding refuses a second time).
  // Someone on their way to a school's invite gets the team's welcome when
  // they accept it instead (owner, 2026-12-08).
  const email = profile.email;
  if (email && !values.next?.startsWith("/school")) {
    await afterResponse(async () => {
      // Their own invite link rides along; the email goes without it if the
      // read fails.
      const referrals = await getMyReferrals(supabase).catch(() => null);
      await welcomeLearner(email, profile.id, {
        fullName: values.fullName,
        username: values.username,
        inviteCode: referrals?.code ?? null,
        origin: originOf(),
      });
    });
  }
  forgetMe(headers);
  // The whole page loads again, so the browser's session has the new name.
  throw redirectDocument(afterSignIn(values.next), { headers });
}

export default function Welcome({ loaderData }: Route.ComponentProps) {
  const { next, fullName, suggestion } = loaderData;
  const { methods, fetcher, formRef, busy, formAction } = useServerForm({
    schema: OnboardingSchema,
    key: "welcome",
    defaultValues: { fullName, username: suggestion, isPrivate: false, next },
  });
  const isPrivate = methods.watch("isPrivate") === true;
  return (
    <AuthFrame
      title={
        <>
          Welcome to <em>DriveRush</em>
        </>
      }
      lede="Three things, then you're driving."
    >
      <ServerFormProvider methods={methods}>
        <fetcher.Form
          ref={formRef}
          method="post"
          action={formAction}
          onSubmit={(event) => {
            analytics.onboardingSubmitted({ is_private: isPrivate });
            // The ads' sign-up (owner, 2026-12-06; only after Allow).
            adEvent("CompleteRegistration");
            return methods.handleSubmit(event);
          }}
          noValidate
          className="flex flex-col gap-4"
        >
          <HoneypotInputs />
          <InputField
            name="fullName"
            label="Your name"
            description="Your driving school sees it. Others see it only if your profile is public."
            disabled={busy}
            inputProps={{
              autoComplete: "name",
              autoFocus: !fullName,
              placeholder: "Mark Kamau",
              maxLength: 80,
            }}
          />
          <UsernameField disabled={busy} />
          <SwitchField
            name="isPrivate"
            label="Private profile"
            description={
              isPrivate
                ? "Other learners see a lock and m****, never your name. Your driving school still sees who you are."
                : "Other learners see your username on the leaderboards and can open your profile."
            }
            disabled={busy}
          />
          <Button
            type="submit"
            variant="rush"
            size="xl"
            className="mt-2"
            isLoading={busy}
          >
            Let's go
          </Button>
        </fetcher.Form>
      </ServerFormProvider>
    </AuthFrame>
  );
}
