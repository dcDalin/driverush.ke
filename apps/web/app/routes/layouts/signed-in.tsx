/**
 * The sign-in wall (owner, 2026-12-04: accounts are required): every
 * product page sits under this layout, which draws nothing of its own. Its
 * middleware (`signedInMiddleware`) sends a guest to `/sign-in` and someone
 * not yet onboarded to `/welcome`, then keeps the page out of every cache.
 * It has a loader so that moving to a product page from a public one always
 * asks the server (a page with no loader of its own would not); the loader
 * hands down the person's profile (`useMe`). Used twice in `routes.ts`:
 * inside the site's frame and around the full-screen pages and dashboards.
 */
import { Outlet, type ShouldRevalidateFunctionArgs } from "react-router";

import { isStaffRole } from "~/database/auth/roles";
import { signedInMiddleware, signedInOf } from "~/lib/auth/gate.server";

import type { Route } from "./+types/signed-in";

export const middleware: Route.MiddlewareFunction[] = [signedInMiddleware];

export function loader({ context }: Route.LoaderArgs) {
  const { profile, caller } = signedInOf(context);
  return {
    me: {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      username: profile.username,
      isPrivate: profile.isPrivate,
      avatarUrl: profile.avatarUrl,
      // From the session's role claim: no extra read. Only decides what the
      // page offers (staff's `?sponsor=` on the board); the database checks
      // again on everything it guards.
      staff: isStaffRole(caller.role),
    },
  };
}

/**
 * Asked again after a form (a new username shows at once), never on a plain
 * move between pages: the middleware still runs whenever a page's own loader
 * asks the server.
 */
export function shouldRevalidate({
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return formMethod ? defaultShouldRevalidate : false;
}

export default function SignedInLayout() {
  return <Outlet />;
}
