/**
 * `/account/settings` (owner, 2026-12-04): the learner's profile and
 * account. Their name, username and public or private (the same rules as
 * /welcome, through `update_my_profile`; a new username frees the old one
 * at once), a new password (with the one they have now; an account made
 * with Google sets its first one through "Forgot your password"), and
 * signing out. Behind the wall.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { SignOutIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  InputField,
  ServerFormProvider,
  SwitchField,
} from "@workspace/ui/components/ui/forms/server";
import { cn } from "@workspace/ui/lib/utils";
import { data, Form, Link } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
} from "~/components/account/account-page";
import { UsernameField } from "~/components/account/username-field";
import { PageHero } from "~/components/page/page-hero";
import { setPassword, signInWithPassword } from "~/database/auth/sign-in";
import { syncSessionName, updateMyProfile } from "~/database/profiles/profile";
import { signedInOf } from "~/lib/auth/gate.server";
import { forgetMe } from "~/lib/auth/me-cookie.server";
import { PASSWORD_RULE } from "~/lib/auth/sign-in";
import { readFormIntent } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { ChangePasswordSchema } from "~/schemas/auth";
import { ProfileSettingsSchema } from "~/schemas/profile";

import type { Route } from "./+types/account-settings";

export function meta() {
  return [
    { title: "Settings | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export function loader({ context }: Route.LoaderArgs) {
  const { headers, profile, caller } = signedInOf(context);
  // How they sign in, from the token the wall already checked (owner,
  // 2026-12-05: nothing on the page waits): no second trip to Auth.
  const providers = caller.providers ?? [];
  return data(
    {
      profile: {
        fullName: profile.fullName ?? "",
        username: profile.username ?? "",
        isPrivate: profile.isPrivate,
        email: profile.email,
      },
      hasPassword: providers.includes("email"),
      google: providers.includes("google"),
    },
    { headers },
  );
}

export async function action({ request, context }: Route.ActionArgs) {
  const { supabase, headers, profile } = signedInOf(context);
  const formData = await request.formData();
  switch (readFormIntent(formData)) {
    case "profile": {
      const { errors, data: values } = await validateForm(
        formData,
        ProfileSettingsSchema,
      );
      if (errors)
        return dataWithError(
          { ok: false as const, errors },
          "Check your profile and try again.",
          { status: 400, headers },
        );
      const result = await updateMyProfile(supabase, values);
      if (result.error) {
        const field = /username/i.test(result.error) ? "username" : "fullName";
        return dataWithError(
          {
            ok: false as const,
            errors: { [field]: { message: result.error } },
          },
          result.error,
          { status: 400, headers },
        );
      }
      await syncSessionName(supabase, values);
      // The wall's kept profile has the old name: read it again next time.
      forgetMe(headers);
      return dataWithSuccess({ ok: true as const }, "Your profile is saved.", {
        headers,
      });
    }
    case "password": {
      const { errors, data: values } = await validateForm(
        formData,
        ChangePasswordSchema,
      );
      if (errors)
        return dataWithError(
          { ok: false as const, errors },
          "Check the passwords and try again.",
          { status: 400, headers },
        );
      // The password they have now, checked by signing in with it.
      const again = await signInWithPassword(
        supabase,
        profile.email ?? "",
        values.currentPassword,
      );
      if (again.error)
        return dataWithError(
          {
            ok: false as const,
            errors: {
              currentPassword: { message: "That is not your password now." },
            },
          },
          "That is not your password now.",
          { status: 400, headers },
        );
      const set = await setPassword(supabase, values.password);
      if (set.error)
        return dataWithError({ ok: false as const }, set.error, {
          status: 400,
          headers,
        });
      return dataWithSuccess(
        { ok: true as const },
        "Your new password is set.",
        { headers },
      );
    }
    default:
      return dataWithError(
        { ok: false as const },
        "Something is missing. Reload and try again.",
        { status: 400, headers },
      );
  }
}

function ProfileForm({
  profile,
}: {
  profile: Route.ComponentProps["loaderData"]["profile"];
}) {
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: ProfileSettingsSchema,
    key: "profile",
    defaultValues: {
      intent: "profile" as const,
      fullName: profile.fullName,
      username: profile.username,
      isPrivate: profile.isPrivate,
    },
  });
  const isPrivate = methods.watch("isPrivate") === true;
  return (
    <ServerFormProvider methods={methods}>
      <fetcher.Form
        ref={formRef}
        method="post"
        onSubmit={methods.handleSubmit}
        noValidate
        className="flex flex-col gap-4"
      >
        <HoneypotInputs />
        <InputField
          name="fullName"
          label="Your name"
          description="Your driving school sees it. Others see it only if your profile is public."
          disabled={busy}
          inputProps={{ autoComplete: "name", maxLength: 80 }}
        />
        <UsernameField disabled={busy} current={profile.username} />
        <SwitchField
          name="isPrivate"
          label="Private profile"
          description={
            isPrivate
              ? "Other learners see a lock and your username's first letter, never your name. Your driving school still sees who you are."
              : "Other learners see your username on the leaderboards and can open your profile."
          }
          disabled={busy}
        />
        <Button
          type="submit"
          variant="rush"
          isLoading={busy}
          className="self-start rounded-full px-6"
        >
          Save profile
        </Button>
      </fetcher.Form>
    </ServerFormProvider>
  );
}

function PasswordForm() {
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: ChangePasswordSchema,
    key: "password",
    resetOnSuccess: true,
    defaultValues: {
      intent: "password" as const,
      currentPassword: "",
      password: "",
    },
  });
  return (
    <ServerFormProvider methods={methods}>
      <fetcher.Form
        ref={formRef}
        method="post"
        onSubmit={methods.handleSubmit}
        noValidate
        className="flex flex-col gap-4"
      >
        <HoneypotInputs />
        <InputField
          name="currentPassword"
          label="Password now"
          disabled={busy}
          inputProps={{ type: "password", autoComplete: "current-password" }}
        />
        <InputField
          name="password"
          label="New password"
          description={PASSWORD_RULE}
          disabled={busy}
          inputProps={{ type: "password", autoComplete: "new-password" }}
        />
        <Button
          type="submit"
          variant="paper"
          isLoading={busy}
          className="self-start rounded-full px-6"
        >
          Change password
        </Button>
      </fetcher.Form>
    </ServerFormProvider>
  );
}

export default function AccountSettings({ loaderData }: Route.ComponentProps) {
  const { profile, hasPassword, google } = loaderData;
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={
          <>
            Your <em>settings</em>
          </>
        }
        lede={profile.email ? `Signed in as ${profile.email}.` : undefined}
        actions={
          profile.username ? (
            <Button asChild variant="paper" className="rounded-full px-6">
              <Link to={`/${profile.username}`}>Your profile</Link>
            </Button>
          ) : undefined
        }
      />
      <AccountColumn>
        <section
          aria-labelledby="profile-heading"
          className={cn(ACCOUNT_CARD, "flex flex-col gap-5 p-6")}
        >
          <div className="flex flex-col gap-1">
            <h2
              id="profile-heading"
              className="m-0 font-display text-[19px] font-bold tracking-tight"
            >
              Profile
            </h2>
            <p className="m-0 text-[14px] text-ink-3">
              Others see you as{" "}
              <strong className="text-ink">@{profile.username}</strong> on the
              leaderboards, never your email.
            </p>
          </div>
          <ProfileForm
            key={`${profile.username}:${profile.fullName}:${profile.isPrivate}`}
            profile={profile}
          />
        </section>

        <section
          aria-labelledby="password-heading"
          className={cn(ACCOUNT_CARD, "flex flex-col gap-4 p-6")}
        >
          <h2
            id="password-heading"
            className="m-0 font-display text-[19px] font-bold tracking-tight"
          >
            Password
          </h2>
          {hasPassword ? (
            <PasswordForm />
          ) : (
            <p className="m-0 text-[14px] text-ink-3">
              {google
                ? "You sign in with Google. To sign in with your email too, set a password: "
                : "Set a password: "}
              <Link to="/forgot-password" className="underline">
                we email you a code
              </Link>
              .
            </p>
          )}
        </section>

        <section className={cn(ACCOUNT_CARD, "flex flex-col gap-3 p-6")}>
          <h2 className="m-0 font-display text-[19px] font-bold tracking-tight">
            More
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="paper" size="sm" className="rounded-full">
              <Link to="/account/notifications/settings">Notifications</Link>
            </Button>
            <Button asChild variant="paper" size="sm" className="rounded-full">
              <Link to="/account/schools">Your schools</Link>
            </Button>
            <Button asChild variant="paper" size="sm" className="rounded-full">
              <Link to="/privacy">Privacy</Link>
            </Button>
            <Button asChild variant="paper" size="sm" className="rounded-full">
              <Link to="/terms">Terms</Link>
            </Button>
          </div>
          <Form method="post" action="/sign-out" reloadDocument>
            <Button
              type="submit"
              variant="quiet"
              size="sm"
              className="mt-2 px-0"
            >
              <Icon icon={SignOutIcon} size={16} />
              Sign out
            </Button>
          </Form>
        </section>
      </AccountColumn>
    </AccountPage>
  );
}
