/**
 * `/account/notifications/unsubscribe?t=…` (owner, 2026-12-21): the
 * "Unsubscribe from all emails" button under every email DriveRush sends.
 * People wrote in asking for no more emails; this is one tap. The link is
 * signed (`readUnsubscribeLink`) and names a person or one of DriveRush's
 * own emails, never the address, so it works signed out, on any phone, and
 * for someone a school invited who has no account.
 *
 * Opening it changes nothing (mail scanners open links); the tap
 * unsubscribes the address (`set_link_emails`), and "Turn emails back on"
 * undoes it. A mail app's own Unsubscribe button (RFC 8058, the email's
 * List-Unsubscribe-Post header) posts here directly with the token in the
 * address. Sign-in codes, and a school's emails about its bank and deal,
 * still go.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { data, Link, useFetcher, useSearchParams } from "react-router";
import { z } from "zod";

import { AccountPage } from "~/components/account/account-page";
import { PageHero } from "~/components/page/page-hero";
import { linkEmailsOff, setLinkEmails } from "~/database/notifications";
import { getSupabaseServiceClient } from "~/database/supabase/service.server";
import { formFields } from "~/lib/forms/form-intent";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { readUnsubscribeLink } from "~/lib/notifications/stop-token.server";

import type { Route } from "./+types/account-email-unsubscribe";

export function meta() {
  return [
    { title: "Unsubscribe from all emails | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ url }: Route.LoaderArgs) {
  const claim = await readUnsubscribeLink(url.searchParams.get("t"));
  const off = claim
    ? await linkEmailsOff(getSupabaseServiceClient(), claim)
    : null;
  return data(
    off === null
      ? { valid: false as const, off: false }
      : { valid: true as const, off },
  );
}

const UnsubscribeSchema = z.object({
  t: z.string().min(1).max(2048).optional(),
  intent: z.enum(["off", "on"]).optional(),
  "List-Unsubscribe": z.literal("One-Click").optional(),
});

export async function action({ request, url }: Route.ActionArgs) {
  const parsed = UnsubscribeSchema.safeParse(
    formFields(await request.formData()),
  );
  const fields = parsed.success ? parsed.data : {};
  const claim = await readUnsubscribeLink(
    fields.t ?? url.searchParams.get("t"),
  );
  if (!claim) return data({ ok: false as const }, { status: 400 });
  const off = fields.intent !== "on";
  const changed = await setLinkEmails(getSupabaseServiceClient(), claim, {
    off,
    source: fields["List-Unsubscribe"] ? "mail_app" : "link",
  });
  if (changed.error || changed.data === null) {
    console.error(`[unsubscribe] ${changed.error ?? "no address"}`);
    return data({ ok: false as const }, { status: 500 });
  }
  return data({ ok: true as const, off });
}

export default function Unsubscribe({ loaderData }: Route.ComponentProps) {
  const change = useInlineAction("unsubscribe");
  const answer = useFetcher<typeof action>({ key: "unsubscribe" }).data;
  const token = useSearchParams()[0].get("t") ?? "";
  const off = answer?.ok ? answer.off : loaderData.off;
  const settingsLink = (
    <Link
      to="/account/notifications/settings"
      className="font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4"
    >
      notification settings
    </Link>
  );
  const failed =
    answer && !answer.ok ? (
      <p className="m-0 text-[14px] text-danger-strong" role="alert">
        That did not work. Try again in a minute.
      </p>
    ) : null;
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={
          <>
            Unsubscribe from all <em>emails</em>
          </>
        }
        lede={
          !loaderData.valid ? (
            <>
              This link has expired or was changed. Sign in and turn emails off
              in {settingsLink}.
            </>
          ) : off ? (
            <span role="status">
              Done. DriveRush will not email you any more. You still see your
              notifications in the app. Sign-in codes still come when you ask
              for one, and a school&rsquo;s owner still gets emails about its
              bank and its agreement.
            </span>
          ) : answer?.ok ? (
            <span role="status">
              Emails are back on. Choose which ones you get in {settingsLink}.
            </span>
          ) : (
            <>
              Stop every email from DriveRush? You will still see your
              notifications in the app, and you can turn emails back on any
              time.
            </>
          )
        }
        actions={
          loaderData.valid ? (
            <div className="flex flex-col items-center gap-3">
              {off ? (
                <Button
                  type="button"
                  variant="paper"
                  size="lg"
                  className="rounded-full"
                  isLoading={change.busy}
                  onClick={() => void change.submit({ t: token, intent: "on" })}
                >
                  Turn emails back on
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="rush"
                  size="lg"
                  className="rounded-full"
                  isLoading={change.busy}
                  onClick={() =>
                    void change.submit({ t: token, intent: "off" })
                  }
                >
                  Unsubscribe from all emails
                </Button>
              )}
              {failed}
            </div>
          ) : undefined
        }
      />
    </AccountPage>
  );
}
