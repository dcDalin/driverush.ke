/**
 * The account entry in the top bar: "Sign in" for a guest (a link to
 * `/sign-in` that comes back here); once signed in,
 * the learner's picture (Google's, or their initial) and first name, so it
 * is plain at a glance that they are in (owner, 2026-11-28), with its menu
 * (`account-menu.tsx`, loaded only then: guests never pay for it).
 * Nothing at all when this build has accounts off, and an empty slot of the
 * same size while the browser reads the session or the menu loads, so the
 * bar never jumps.
 */
import * as React from "react";
import { Link } from "react-router";

import { Button } from "~/components/ui/button";
import { useSession } from "~/lib/auth/session";
import { useSignInHref } from "~/lib/auth/use-sign-in-href";

const AccountMenu = React.lazy(() => import("./account-menu"));

const EMPTY_SLOT = <span aria-hidden className="inline-block h-10 w-10" />;

export function AccountButton() {
  const session = useSession();
  const signIn = useSignInHref();

  if (session.status === "off") return null;
  if (session.status === "loading") return EMPTY_SLOT;

  if (session.status === "signed-out") {
    return (
      // A plain ink pill, the shape of the bar it sits in (owner, 2026-12-03).
      <Button
        asChild
        variant="ink"
        size="sm"
        className="h-10 rounded-full px-5 text-[14px]"
      >
        <Link to={signIn}>Sign in</Link>
      </Button>
    );
  }

  return (
    <React.Suspense fallback={EMPTY_SLOT}>
      <AccountMenu session={session} />
    </React.Suspense>
  );
}
