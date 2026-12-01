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

import { SiteNav } from "~/components/brand/site-nav";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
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
  return (
    <>
      <SiteNav />
      <main className="mx-auto min-h-screen w-full max-w-xl px-5 pb-24 text-ink sm:px-9">
        <section className="flex flex-col gap-4 py-10">
          <h1 className="m-0 font-display text-[28px] font-bold tracking-tight">
            Stop these emails
          </h1>
          {!loaderData.valid ? (
            <p className="m-0 text-ink-2">
              This link has expired or was changed. Sign in and choose what you
              hear in{" "}
              <Link to="/account/notifications/settings">
                notification settings
              </Link>
              .
            </p>
          ) : answer?.ok ? (
            <p className="m-0 text-ink-2" role="status">
              Done. You will not get emails for &ldquo;{loaderData.label}&rdquo;
              any more. You still see them in the app. Change it any time in{" "}
              <Link to="/account/notifications/settings">
                notification settings
              </Link>
              .
            </p>
          ) : (
            <>
              <p className="m-0 text-ink-2">
                Stop emails for &ldquo;{loaderData.label}&rdquo;? You will still
                see them in the app.
              </p>
              {answer && !answer.ok ? (
                <p className="m-0 text-danger-strong" role="alert">
                  That did not work. Try again in a minute.
                </p>
              ) : null}
              <div>
                <Button
                  type="button"
                  disabled={stop.busy}
                  onClick={() => void stop.submit({ t: token })}
                >
                  {stop.busy ? <Spinner /> : null}
                  Stop these emails
                </Button>
              </div>
            </>
          )}
        </section>
      </main>
    </>
  );
}
