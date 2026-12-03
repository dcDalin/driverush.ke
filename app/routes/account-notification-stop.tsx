/**
 * `/account/notifications/stop?t=…` (owner, 2026-11-30): the "Stop these
 * emails" link at the foot of every notification email. The link is signed
 * (`app/lib/notifications/stop-token.server.ts`), so it works signed out
 * and on another phone.
 *
 * Opening it changes nothing (mail scanners open links); the person taps
 * "Stop these emails" to turn that kind's email off everywhere. Mail apps'
 * own Unsubscribe button (RFC 8058, the email's List-Unsubscribe-Post
 * header) posts here directly with the token in the address.
 */
import { data, Link, useFetcher, useSearchParams } from "react-router";
import { z } from "zod";

import { AccountPage } from "~/components/account/account-page";
import { PageHero } from "~/components/page/page-hero";
import { Button } from "~/components/ui/button";
import { stopNotificationEmail } from "~/database/notifications";
import { getSupabaseServiceClient } from "~/database/supabase/service.server";
import { privatePage } from "~/lib/auth/private-page.server";
import { formFields } from "~/lib/forms/form-intent";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { KINDS } from "~/lib/notifications/kinds";
import { readStopLink } from "~/lib/notifications/stop-token.server";

import type { Route } from "./+types/account-notification-stop";

export function meta() {
  return [
    { title: "Stop these emails | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

const labelOf = (kind: string) =>
  KINDS.find((k) => k.key === kind)?.label ?? kind;

export async function loader({ url }: Route.LoaderArgs) {
  const claim = await readStopLink(url.searchParams.get("t"));
  return data(
    claim
      ? { valid: true as const, label: labelOf(claim.kind) }
      : { valid: false as const, label: null },
  );
}

const StopSchema = z.object({
  t: z.string().min(1).max(2048).optional(),
  "List-Unsubscribe": z.literal("One-Click").optional(),
});

export async function action({ request, url }: Route.ActionArgs) {
  const parsed = StopSchema.safeParse(formFields(await request.formData()));
  const token =
    (parsed.success ? parsed.data.t : undefined) ?? url.searchParams.get("t");
  const claim = await readStopLink(token);
  if (!claim) return data({ ok: false as const }, { status: 400 });
  const stopped = await stopNotificationEmail(getSupabaseServiceClient(), {
    user: claim.user,
    kind: claim.kind,
  });
  if (stopped.error) {
    console.error(`[stop-email] ${stopped.error}`);
    return data({ ok: false as const }, { status: 500 });
  }
  return data({ ok: true as const });
}

export default function StopEmails({ loaderData }: Route.ComponentProps) {
  const stop = useInlineAction("stop-email");
  const answer = useFetcher<typeof action>({ key: "stop-email" }).data;
  const token = useSearchParams()[0].get("t") ?? "";
  const settingsLink = (
    <Link
      to="/account/notifications/settings"
      className="font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4"
    >
      notification settings
    </Link>
  );
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={
          <>
            Stop these <em>emails</em>
          </>
        }
        lede={
          !loaderData.valid ? (
            <>
              This link has expired or was changed. Sign in and choose what you
              hear in {settingsLink}.
            </>
          ) : answer?.ok ? (
            <span role="status">
              Done. You will not get emails for &ldquo;{loaderData.label}&rdquo;
              any more. You still see them in the app. Change it any time in{" "}
              {settingsLink}.
            </span>
          ) : (
            <>
              Stop emails for &ldquo;{loaderData.label}&rdquo;? You will still
              see them in the app.
            </>
          )
        }
        actions={
          loaderData.valid && !answer?.ok ? (
            <div className="flex flex-col items-center gap-3">
              <Button
                type="button"
                variant="rush"
                size="lg"
                className="rounded-full"
                isLoading={stop.busy}
                onClick={() => void stop.submit({ t: token })}
              >
                Stop these emails
              </Button>
              {answer && !answer.ok ? (
                <p className="m-0 text-[14px] text-danger-strong" role="alert">
                  That did not work. Try again in a minute.
                </p>
              ) : null}
            </div>
          ) : undefined
        }
      />
    </AccountPage>
  );
}
