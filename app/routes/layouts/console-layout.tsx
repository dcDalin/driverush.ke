/**
 * The console's frame, around every page under `/console`: DriveRush staff
 * (su and admin, on a password or Google session and its authenticator
 * code) get the side menu and the page; staff still to give the code go to
 * `/sign-in/two-step`; anyone else gets the reason, and a way to sign in
 * where that helps.
 *
 *   /console                    Overview: what needs you, the numbers
 *   /console/schools            every school (search, filters, pages)
 *   /console/schools/new        "New school", a modal over the list
 *   /console/schools/:schoolId  one school
 *   /console/payments           banks to check, totals, every payment
 *   /console/staff              (su) who holds a staff role
 *   /console/staff/grant        "Add staff", a modal over the list
 *
 * The frame's own loader is small: who is here, and the menu's badges. The
 * gate is asked once per request by the middleware; each page's loader reads
 * it (`consoleGateOf`) and returns `GATED` for anyone the frame turns away.
 * A change anywhere in the console revalidates every open console page.
 */
import type * as React from "react";
import { data, Outlet, redirect } from "react-router";

import { SiteFrame } from "~/components/brand/site-frame";
import { ConsoleShell } from "~/components/console/shell";
import { FrameError } from "~/components/school/frame-error";
import { NeedsSignIn, NothingHere } from "~/components/school/signed-out";
import { listBankRequests } from "~/database/billing/school";
import { twoStepHref } from "~/lib/auth/hrefs";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { consoleAction } from "~/lib/console/action.server";
import {
  consoleGateMiddleware,
  consoleGateOf,
} from "~/lib/console/gate.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { useLiveRevalidate } from "~/lib/realtime/use-live-revalidate";
import { oncePerRequest } from "~/lib/server/once-per-request";
import { frameShouldRevalidate } from "~/lib/ui/frame-revalidate";

import type { Route } from "./+types/console-layout";

export function meta() {
  return [
    { title: "Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/**
 * About one person: never kept by a cache. Then who may come in, asked once
 * for the layout and every page under it (`consoleGateMiddleware`).
 */
export const middleware: Route.MiddlewareFunction[] = [
  privatePage,
  consoleGateMiddleware,
];

export async function loader({
  request,
  url,
  context: router,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { headers } = context;
  // Staff who have not given their authenticator code give it first.
  if (!gate.ok && gate.state === "two-step")
    throw redirect(twoStepHref(url.pathname + url.search), { headers });
  if (!gate.ok) return data({ state: gate.state }, { headers });
  // A failed count drops the badge, never the console.
  const banks = await oncePerRequest(request, "bank-requests", () =>
    listBankRequests(context.supabase),
  ).catch(() => []);
  return data(
    { state: "ok" as const, su: gate.su, badges: { banks: banks.length } },
    { headers },
  );
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

/** Moving about inside the frame reads nothing again (`frameShouldRevalidate`). */
export const shouldRevalidate = frameShouldRevalidate;

export default function ConsoleLayout({ loaderData }: Route.ComponentProps) {
  useLiveRevalidate(loaderData.state === "ok" ? ["console"] : []);
  useRevalidateOnSession();
  if (loaderData.state === "ok") {
    return (
      <ConsoleShell su={loaderData.su} badges={loaderData.badges}>
        <Outlet />
      </ConsoleShell>
    );
  }
  return (
    <OutsideFrame>
      {loaderData.state === "signed-out" ? (
        <NeedsSignIn
          title="Console"
          body="For DriveRush staff. Sign in with Google or your email and password."
        />
      ) : loaderData.state === "sign-in-again" ? (
        <NeedsSignIn
          title="Sign in again"
          body="You are DriveRush staff, but this visit started with an emailed code, as a password reset does. Sign in again with Google or your password to open the console."
        />
      ) : (
        <NothingHere
          title="Staff only"
          body="This account has no DriveRush staff role."
        />
      )}
    </OutsideFrame>
  );
}

/** Not let in: the site's chrome, so there is a way back to the site. */
function OutsideFrame({ children }: { children: React.ReactNode }) {
  return (
    <SiteFrame footer={false}>
      <main className="mx-auto min-h-screen w-full max-w-5xl px-5 pb-24 text-ink sm:px-9">
        {children}
      </main>
    </SiteFrame>
  );
}

/**
 * A failed page or change, inside the dashboard's words (`FrameError`), and
 * inside the console's menu when the frame itself loaded, so staff can move
 * on to another page.
 */
export function ErrorBoundary({ error, loaderData }: Route.ErrorBoundaryProps) {
  if (loaderData?.state === "ok") {
    return (
      <ConsoleShell su={loaderData.su} badges={loaderData.badges}>
        <FrameError error={error} />
      </ConsoleShell>
    );
  }
  return (
    <OutsideFrame>
      <FrameError error={error} />
    </OutsideFrame>
  );
}
