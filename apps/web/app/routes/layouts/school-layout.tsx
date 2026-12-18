/**
 * A driving school's dashboard, as a frame (side menu, top bar) around one
 * page per section, the way the console is built:
 *
 *   /school/:schoolId               Overview: what needs you, the numbers
 *   /school/:schoolId/students      everyone added, progress and passes
 *   /school/:schoolId/students/add  "Add student", a modal over the list
 *   /school/:schoolId/passes        code and link, price, bank, earnings
 *   /school/:schoolId/team          (owner) the owner and admins
 *   /school/:schoolId/team/add      "Add admin", a modal over the list
 *   /school/:schoolId/branches      (owner) rename, close
 *   /school/:schoolId/branches/add  "Add branch", a modal over the list
 *   /school/:schoolId/profile       (owner, staff) what learners read
 *
 * The frame's loader reads everything once (`loadSchool`); the pages have no
 * loader and read it through `useSchool()`. Every route's action opens with
 * `requireUser` and hands over to `schoolAction`. A change revalidates the
 * frame, so every open page follows; typing in a list's search does not.
 */
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Button } from "@workspace/ui/components/ui/button";
import type * as React from "react";
import { data, Link, Outlet } from "react-router";

import { SiteFrame } from "~/components/brand/site-frame";
import { DashShell } from "~/components/console/shell";
import { SchoolHelpButton } from "~/components/help/help-button";
import { NotificationBell } from "~/components/notifications/notification-bell";
import { FrameError } from "~/components/school/frame-error";
import { SchoolSwitcher } from "~/components/school/school-switcher";
import {
  NeedsSignIn,
  NothingHere,
  Notice,
} from "~/components/school/signed-out";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { dealAccepted, upcomingDeal } from "~/lib/payments/deal";
import { useLiveRevalidate } from "~/lib/realtime/use-live-revalidate";
import { schoolAction } from "~/lib/school/action.server";
import { rememberSchool } from "~/lib/school/last-school.server";
import { loadSchool } from "~/lib/school/load.server";
import { schoolNav, schoolPath } from "~/lib/school/nav";
import { timed } from "~/lib/server/server-timing.server";
import { frameShouldRevalidate } from "~/lib/ui/frame-revalidate";

import type { Route } from "./+types/school-layout";

export function meta({ loaderData: loaded }: Route.MetaArgs) {
  const name = loaded && loaded.state === "ok" ? loaded.school.name : "School";
  return [
    { title: `${name} | School dashboard | DriveRush` },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export async function loader({ request, params }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const school = await timed(request, "school", () =>
    loadSchool(context, params.schoolId),
  );
  // Someone who runs several schools comes back to this one from `/school`.
  if (school.state === "ok" && school.role !== "staff") {
    context.headers.append("Set-Cookie", rememberSchool(params.schoolId));
  }
  return data(school, { headers: context.headers });
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

/** Moving about inside the frame reads nothing again (`frameShouldRevalidate`). */
export const shouldRevalidate = frameShouldRevalidate;

const ROLE_LABEL = {
  owner: "School owner",
  admin: "Branch admin",
} as const;

export default function SchoolLayout({ loaderData }: Route.ComponentProps) {
  const ok = loaderData.state === "ok";
  useLiveRevalidate(ok ? [`school:${loaderData.school.id}`] : []);
  useRevalidateOnSession();
  if (!ok) {
    return (
      <OutsideFrame>
        {loaderData.state === "signed-out" ? (
          <NeedsSignIn
            title="School dashboard"
            body="Sign in with the email your school added you with to see your students and their progress."
          />
        ) : loaderData.state === "setting-up" ? (
          <NothingHere
            title={`DriveRush is setting up ${loaderData.name}`}
            body="You can work here once DriveRush hands the school to its owner. We will email you then."
          />
        ) : loaderData.state === "staff" ? (
          <Notice
            title="This is the school's own dashboard"
            body="DriveRush staff set a school up, hand it to its owner and look inside it from the console. Only the school's owner and admins work here."
            action={
              <Button asChild variant="rush" size="lg" className="rounded-full">
                <Link to={`/console/schools/${loaderData.schoolId}`}>
                  Open it in the console
                </Link>
              </Button>
            }
          />
        ) : (
          <NothingHere
            title="Not your school"
            body="This account is not an owner or admin of this school."
          />
        )}
      </OutsideFrame>
    );
  }
  return (
    <SchoolFrame loaded={loaderData}>
      <Outlet />
    </SchoolFrame>
  );
}

type Loaded = Extract<Route.ComponentProps["loaderData"], { state: "ok" }>;

/** The dashboard's menu and top bar, and a word when the school is paused. */
function SchoolFrame({
  loaded,
  children,
}: {
  loaded: Loaded;
  children: React.ReactNode;
}) {
  const { school, canManage, passInfo, role, deals } = loaded;
  const bankNeeded =
    canManage && !passInfo?.ready && !passInfo?.pending_bank_label;
  // The deal in force waits for the owner's yes (owner, 2026-12-11): no new
  // students until then. One set to start later is theirs to accept too.
  const accepted = dealAccepted(deals);
  const dealToRead =
    role === "owner" &&
    (!accepted || upcomingDeal(deals)?.acknowledged_at === null);
  return (
    <DashShell
      home={schoolPath(school.id)}
      title={school.name}
      tag="School"
      groups={schoolNav(school.id, { canManage, bankNeeded, dealToRead })}
      roleLabel={role === "staff" ? "DriveRush staff" : ROLE_LABEL[role]}
      switcher={
        role === "staff" ? undefined : (
          <SchoolSwitcher schoolId={school.id} schoolName={school.name} />
        )
      }
      actions={
        <>
          <SchoolHelpButton />
          <NotificationBell schoolId={school.id} />
        </>
      }
    >
      {school.status === "suspended" || school.status === "archived" ? (
        <Alert variant="warn">
          <AlertBody>
            <AlertTitle>This school is paused</AlertTitle>
            <AlertDescription>
              DriveRush has paused {school.name}: it is off the site and the
              board, its learners do not get its cars, and nothing here can
              change. Ask DriveRush what is needed to open it again.
            </AlertDescription>
          </AlertBody>
        </Alert>
      ) : null}
      {!accepted && school.status === "active" && role !== "staff" ? (
        <Alert variant="warn" data-testid="deal-to-accept">
          <AlertBody>
            <AlertTitle>Accept your agreement with DriveRush</AlertTitle>
            <AlertDescription>
              {role === "owner"
                ? "Until you accept it, you cannot add students, and new learners cannot join through you."
                : "Until your school's owner accepts it, nobody can add students, and new learners cannot join through you."}{" "}
              Your students keep their passes and can renew.
            </AlertDescription>
            {role === "owner" ? (
              <div className="mt-3">
                <Button asChild size="sm" variant="rush">
                  <Link to={schoolPath(school.id, "agreement")}>
                    Read and accept
                  </Link>
                </Button>
              </div>
            ) : null}
          </AlertBody>
        </Alert>
      ) : null}
      {children}
    </DashShell>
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
 * inside the dashboard's menu when the frame itself loaded, so the owner can
 * move on to another page.
 */
export function ErrorBoundary({ error, loaderData }: Route.ErrorBoundaryProps) {
  if (loaderData?.state === "ok") {
    return (
      <SchoolFrame loaded={loaderData}>
        <FrameError error={error} />
      </SchoolFrame>
    );
  }
  return (
    <OutsideFrame>
      <FrameError error={error} />
    </OutsideFrame>
  );
}
