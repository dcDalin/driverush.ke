/**
 * `/account/settings` (owner, 2026-12-03): what others see of the learner.
 * The name the leaderboards show (their first name and the surname's
 * initial unless they write their own; never an email, link or phone
 * number) and "Show me on leaderboards", on unless they turn it off. The
 * name posts as a form (`useServerForm`), the switch saves at once
 * (`useInlineAction`); both through `set_my_leaderboard_settings`.
 */
import { data, Link } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import { PageHero } from "~/components/page/page-hero";
import { Button } from "~/components/ui/button";
import { InputField, ServerFormProvider } from "~/components/ui/forms/server";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import {
  getMyLeaderboardSettings,
  setMyDisplayName,
  setMyLeaderboardVisible,
} from "~/database/profiles/leaderboard-settings";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { formFields, readFormIntent } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { useServerForm } from "~/lib/forms/use-server-form";
import { validateForm } from "~/lib/forms/validate-form.server";
import { DISPLAY_NAME_MAX } from "~/lib/leaderboard/display-name";
import { cn } from "~/lib/utils";
import {
  LeaderboardNameSchema,
  LeaderboardVisibleSchema,
} from "~/schemas/leaderboard";

import type { Route } from "./+types/account-settings";

export function meta() {
  return [
    { title: "Settings | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  const settings = await getMyLeaderboardSettings(supabase);
  return data({ signedIn: true as const, settings }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const formData = await request.formData();
  switch (readFormIntent(formData)) {
    case "set-name": {
      const { errors, data: values } = await validateForm(
        formData,
        LeaderboardNameSchema,
      );
      if (errors)
        return dataWithError(
          { ok: false as const, errors },
          "Check the name and try again.",
          { status: 400, headers },
        );
      const result = await setMyDisplayName(supabase, values.displayName);
      if (result.error)
        return dataWithError({ ok: false as const }, result.error, {
          status: 400,
          headers,
        });
      return dataWithSuccess(
        { ok: true as const },
        values.displayName
          ? "Your name on the leaderboards is saved."
          : "The leaderboards show your first name and initial again.",
        { headers },
      );
    }
    case "set-visible": {
      const parsed = LeaderboardVisibleSchema.safeParse(
        formFields(formData) ?? {},
      );
      if (!parsed.success)
        return dataWithError(
          { ok: false as const },
          "Something is missing. Reload and try again.",
          { status: 400, headers },
        );
      const result = await setMyLeaderboardVisible(
        supabase,
        parsed.data.visible,
      );
      if (result.error)
        return dataWithError({ ok: false as const }, result.error, {
          status: 400,
          headers,
        });
      return dataWithSuccess(
        { ok: true as const },
        parsed.data.visible
          ? "You're on the leaderboards."
          : "You're hidden from the leaderboards.",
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

function NameForm({
  displayName,
  defaultName,
}: {
  displayName: string | null;
  defaultName: string | null;
}) {
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: LeaderboardNameSchema,
    key: "leaderboard-name",
    defaultValues: {
      intent: "set-name" as const,
      displayName: displayName ?? "",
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
          name="displayName"
          label="Your name on the leaderboards"
          description={
            defaultName
              ? `Leave it empty to show ${defaultName}. No email, link or phone number.`
              : "Your first name and initial work well. No email, link or phone number."
          }
          disabled={busy}
          inputProps={{
            placeholder: defaultName ?? "Mark K.",
            maxLength: DISPLAY_NAME_MAX + 10,
            autoComplete: "nickname",
          }}
        />
        <Button
          type="submit"
          variant="rush"
          isLoading={busy}
          className="self-start rounded-full px-6"
        >
          Save name
        </Button>
      </fetcher.Form>
    </ServerFormProvider>
  );
}

function VisibleSwitch({ visible }: { visible: boolean }) {
  const { submit, busy, pending } = useInlineAction("leaderboard-visible");
  // Shows the change at once; the loader brings the saved state.
  const shown = pending === "set-visible" ? !visible : visible;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <Label
          htmlFor="leaderboard-visible"
          className="text-[15px] font-semibold tracking-normal normal-case"
        >
          Show me on leaderboards
        </Label>
        <p className="m-0 text-[13.5px] text-ink-3">
          {shown
            ? "Others see your name, your school and your points."
            : "You're hidden. You still earn points and see your own place."}
        </p>
      </div>
      <Switch
        id="leaderboard-visible"
        checked={shown}
        disabled={busy}
        onCheckedChange={(on) =>
          submit({ intent: "set-visible", visible: String(on) })
        }
      />
    </div>
  );
}

export default function AccountSettings({ loaderData }: Route.ComponentProps) {
  useRevalidateOnSession();
  const title = (
    <>
      Your <em>settings</em>
    </>
  );
  if (!loaderData.signedIn) {
    return (
      <AccountPage>
        <AccountSignIn
          title={title}
          body="Sign in to choose how you show on the leaderboards."
        />
      </AccountPage>
    );
  }
  const { settings } = loaderData;
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={title}
        lede="What others see of you on DriveRush."
        actions={
          <Button asChild variant="paper" className="rounded-full px-6">
            <Link to="/leaderboard">Leaderboards</Link>
          </Button>
        }
      />
      <AccountColumn>
        <section
          aria-labelledby="leaderboards-heading"
          className={cn(ACCOUNT_CARD, "flex flex-col gap-6 p-6")}
        >
          <div className="flex flex-col gap-1">
            <h2
              id="leaderboards-heading"
              className="m-0 font-display text-[19px] font-bold tracking-tight"
            >
              Leaderboards
            </h2>
            <p className="m-0 text-[14px] text-ink-3">
              Others see you as{" "}
              <strong className="text-ink">{settings.shownName}</strong>, never
              your email or full name.
            </p>
          </div>
          <VisibleSwitch visible={settings.visible} />
          <NameForm
            key={settings.displayName ?? ""}
            displayName={settings.displayName}
            defaultName={settings.defaultName}
          />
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
          </div>
        </section>
      </AccountColumn>
    </AccountPage>
  );
}
