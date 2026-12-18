/**
 * The account entry in the top bar (owner, 2026-12-05: the profile must
 * never look missing, however slow the connection).
 *
 *   - Signed in on a page behind the wall: the person comes with the page
 *     (`useMe`, the wall's loader), so the pill is in the server's HTML and
 *     never waits for the browser's session.
 *   - Elsewhere, once the browser has read the session: the same pill from
 *     the session's user.
 *   - Before that: the head script's hint (`<html data-session>` when the
 *     session cookie is there, `signed-in-script.ts`) picks, before first
 *     paint, between the pill's skeleton and "Sign in" (a link to
 *     `/sign-in` that comes back here).
 *
 * The menu (`account-menu.tsx`) is its own chunk, loaded once someone is
 * signed in; until it lands the same pill stands in (`AccountTrigger`), and
 * a tap on it opens the menu as soon as it arrives.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { useSession } from "~/lib/auth/session";
import { useMe } from "~/lib/auth/use-me";
import { useSignInHref } from "~/lib/auth/use-sign-in-href";

import {
  AccountSkeleton,
  AccountTrigger,
  type Person,
  personOf,
} from "./account-trigger";

const AccountMenu = React.lazy(() => import("./account-menu"));

export function AccountButton() {
  const session = useSession();
  const me = useMe();

  // Signed out wins (a sign-out on this page); then the wall's profile,
  // unless the browser is signed in as someone else since.
  const person = React.useMemo(() => {
    if (session.status === "signed-out") return null;
    if (session.status === "signed-in" && session.user.id !== me?.id)
      return personOf(session.user);
    return me ? personOf(me) : null;
  }, [session, me]);

  if (person) return <AccountMenuSlot key={person.id} person={person} />;
  if (session.status === "signed-out") return <SignInLink />;
  return (
    <>
      <AccountSkeleton className="hidden session-hint:inline-flex" />
      <SignInLink className="session-hint:hidden" />
    </>
  );
}

function SignInLink({ className }: { className?: string }) {
  const signIn = useSignInHref();
  return (
    // A plain ink pill, the shape of the bar it sits in (owner, 2026-12-03).
    <Button
      asChild
      variant="ink"
      size="sm"
      className={cn("h-10 rounded-full px-5 text-[14px]", className)}
    >
      <Link to={signIn}>Sign in</Link>
    </Button>
  );
}

function AccountMenuSlot({ person }: { person: Person }) {
  // Tapped before the menu's chunk arrived: it opens when it does.
  const [asked, setAsked] = React.useState(false);
  return (
    <React.Suspense
      fallback={
        <AccountTrigger
          person={person}
          aria-busy={asked || undefined}
          onClick={() => setAsked(true)}
        />
      }
    >
      <AccountMenu person={person} defaultOpen={asked} />
    </React.Suspense>
  );
}
