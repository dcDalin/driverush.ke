/**
 * Who may see the console, for its layout and every page under it. Asked
 * once per request by the console layout's middleware
 * (`consoleGateMiddleware`), which runs for every request that matches a
 * console route, documents and data requests alike, even one that runs a
 * single page's loader. Loaders read the answer (`consoleGateOf`):
 *
 *   signed-out     nobody is signed in
 *   sign-in-again  staff on an emailed-code session (a password reset):
 *                  the role is theirs, the door is not
 *   two-step       staff on a password or Google session who have not
 *                  given their authenticator code yet (owner, 2026-12-06):
 *                  the layout sends them to `/sign-in/two-step`
 *   not-staff      an account with no staff role
 *   ok             DriveRush su or admin, on a password or Google session
 *                  and its authenticator code
 *
 * The layout draws (or redirects) the others itself and never renders the
 * page, so a page's loader just returns `GATED` for them.
 */
import {
  createContext,
  type MiddlewareFunction,
  type RouterContextProvider,
} from "react-router";

import { holdsStaffRole } from "~/database/auth/held-role";
import { isStaffRole, isSuRole } from "~/database/auth/roles";
import { twoStepState } from "~/database/auth/two-step";
import {
  getRequestClient,
  type RequestContext,
  type SignedIn,
} from "~/lib/auth/require.server";

export type ConsoleGate =
  | {
      ok: false;
      state: "signed-out" | "sign-in-again" | "two-step" | "not-staff";
    }
  | { ok: true; staff: SignedIn; su: boolean };

export async function consoleGate(
  context: RequestContext,
): Promise<ConsoleGate> {
  const { caller, supabase } = context;
  if (!caller.signedIn) return { ok: false, state: "signed-out" };
  if (!isStaffRole(caller.role)) {
    const onFile = await holdsStaffRole(supabase, caller.userId);
    if (!onFile) return { ok: false, state: "not-staff" };
    const step = await twoStepState(supabase);
    return {
      ok: false,
      state:
        step === "verify" || step === "enrol" ? "two-step" : "sign-in-again",
    };
  }
  return { ok: true, staff: context as SignedIn, su: isSuRole(caller.role) };
}

/** What a console page's loader returns when the layout will not draw it. */
export const GATED = { gated: true as const };

const gateContext = createContext<ConsoleGate>();

/** The console layout's middleware: the gate, asked once per request. */
export const consoleGateMiddleware: MiddlewareFunction<Response> = async (
  { request, context },
  next,
) => {
  context.set(gateContext, await consoleGate(await getRequestClient(request)));
  return next();
};

/** The gate the middleware asked, for a loader under the console. */
export function consoleGateOf(
  context: Readonly<RouterContextProvider>,
): ConsoleGate {
  return context.get(gateContext);
}
