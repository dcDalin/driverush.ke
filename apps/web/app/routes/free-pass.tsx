/**
 * `/free-pass/:inviteId`: where a free pass's email lands (owner,
 * 2026-12-18). Behind the wall, so a guest signs in or up first and comes
 * back here. The person it was sent to starts their months with one tap
 * ("Start my 3 months": free time on their own track, after any pass
 * running there); anyone else signed in learns it went to another email.
 * An expired, withdrawn or started one says so. Never a sale.
 */
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { data, Link } from "react-router";

import { AccountPage } from "~/components/account/account-page";
import { PageHero } from "~/components/page/page-hero";
import {
  acceptFreePass,
  getMyFreePass,
  type MyFreePass,
} from "~/database/billing/free-passes";
import { refreshEntitlement } from "~/lib/auth/entitlement";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { signOut, useSession } from "~/lib/auth/session";
import { BOARD_PATH } from "~/lib/board-guides";
import { formFields } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { kenyaDates } from "~/lib/kenya-dates";
import { SITE } from "~/lib/site";
import { AcceptFreePassSchema } from "~/schemas/billing";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/free-pass";

export function meta() {
  return [
    { title: "Your free pass | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const id = IdSchema.safeParse(params.inviteId);
  if (!caller.signedIn || !id.success) {
    return data({ pass: null }, { headers });
  }
  return data({ pass: await getMyFreePass(supabase, id.data) }, { headers });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const id = IdSchema.safeParse(params.inviteId);
  const parsed = AcceptFreePassSchema.safeParse(
    formFields(await request.formData()),
  );
  if (!id.success || !parsed.success) {
    return dataWithError({ ok: false as const }, "Reload and try again.", {
      status: 400,
      headers,
    });
  }
  const result = await acceptFreePass(supabase, id.data);
  if (result.error) {
    return dataWithError({ ok: false as const }, result.error, {
      status: 400,
      headers,
    });
  }
  return dataWithSuccess(
    { ok: true as const },
    "Your free months have started. Every level is open.",
    { headers },
  );
}

const dateSaid = (iso: string) =>
  kenyaDates({
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

const monthsSaid = (n: number) => (n === 1 ? "1 month" : `${n} months`);

const pill = "rounded-full";

export default function FreePass({ loaderData, params }: Route.ComponentProps) {
  const { pass } = loaderData;
  return (
    <AccountPage>
      <FreePassHero pass={pass} inviteId={params.inviteId} />
    </AccountPage>
  );
}

function FreePassHero({
  pass,
  inviteId,
}: {
  pass: MyFreePass | null;
  inviteId: string;
}) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const started = pass?.for_me && pass.state === "accepted";
  // The browser's copy of what the learner gets, so the board opens at once.
  React.useEffect(() => {
    if (started && userId) void refreshEntitlement(userId);
  }, [started, userId]);
  const inline = useInlineAction(
    `free-pass:${inviteId}`,
    `/free-pass/${inviteId}`,
  );

  const askAgain = (
    <a
      className="font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4"
      href={`mailto:${SITE.contact.email}`}
    >
      {SITE.contact.email}
    </a>
  );

  if (!pass) {
    return (
      <PageHero
        size="md"
        title={
          <>
            No free pass <em>here</em>
          </>
        }
        lede="This link is not for a free pass. Check the link in your email."
        actions={
          <Button asChild variant="rush" size="lg" className={pill}>
            <Link to="/home">Go home</Link>
          </Button>
        }
      />
    );
  }

  const length = monthsSaid(pass.months);

  if (!pass.for_me) {
    return (
      <PageHero
        size="md"
        title={
          <>
            This free pass is for <em>another email</em>
          </>
        }
        lede={`It was sent to ${pass.email_hint}, and only an account with that email can start it. Sign out, then open the link in the email again and sign in or sign up with that address.`}
        actions={
          <Button
            variant="rush"
            size="lg"
            className={pill}
            onClick={() => void signOut()}
          >
            Sign out
          </Button>
        }
      />
    );
  }

  if (pass.state === "accepted") {
    return (
      <PageHero
        size="md"
        title={
          <>
            Your {length} have <em>started</em>
          </>
        }
        lede={
          pass.pass_ends_at
            ? `The whole course is open until ${dateSaid(pass.pass_ends_at)}: every level, mock test, theory lesson and trainer.`
            : "The whole course is open: every level, mock test, theory lesson and trainer."
        }
        actions={
          <>
            <Button asChild variant="rush" size="lg" className={pill}>
              <Link to={BOARD_PATH}>Go to the board</Link>
            </Button>
            <Button asChild variant="paper" size="lg" className={pill}>
              <Link to="/learn">See the course</Link>
            </Button>
          </>
        }
      />
    );
  }

  if (pass.state === "expired" || pass.state === "withdrawn") {
    return (
      <PageHero
        size="md"
        title={
          pass.state === "expired" ? (
            <>
              This free pass <em>ran out</em>
            </>
          ) : (
            <>
              This free pass was <em>withdrawn</em>
            </>
          )
        }
        lede={
          <>
            {pass.state === "expired"
              ? `It was open until ${dateSaid(pass.expires_at)}. Ask us to send it again:`
              : "It can no longer be started. If you think this is a mistake, write to us:"}{" "}
            {askAgain}
          </>
        }
      />
    );
  }

  const first = pass.full_name?.trim().split(/\s+/)[0];
  return (
    <PageHero
      size="md"
      title={
        <>
          {first ? `${first}, here` : "Here"} is {length} of <em>DriveRush</em>,
          free
        </>
      }
      lede={`The whole course: the Model Town Board in 3D, every theory lesson, mock test and trainer. Your ${length} start when you tap, after any pass you already have. Open until ${dateSaid(pass.expires_at)}.`}
      actions={
        <Button
          variant="rush"
          size="lg"
          className={pill}
          isLoading={inline.busy}
          onClick={() => void inline.submit({ intent: "accept-free-pass" })}
        >
          Start my {length}
        </Button>
      }
    />
  );
}
