/**
 * Where Google sends a learner back after they sign in (`/auth/callback`).
 * The loader swaps the code in the address for a session on the server
 * (the verifier is in the cookie `/auth/google` set), then the whole page
 * loads again at `next`; the wall sends a new account to /welcome first.
 * A refused or broken return shows why, with a way back.
 */
import { data, Link, redirectDocument } from "react-router";

import { AuthFrame } from "~/components/account/auth-frame";
import { Button } from "~/components/ui/button";
import { exchangeSignInCode } from "~/database/auth/sign-in";
import { nextAfterSignIn } from "~/lib/auth/auth-flow.server";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient } from "~/lib/auth/require.server";

import type { Route } from "./+types/auth-callback";

/** The address carries a sign-in code: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export function meta() {
  return [
    { title: "Signing in | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const next = url.searchParams.get("next");
  const code = url.searchParams.get("code");
  const refused =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (code && !refused) {
    const result = await exchangeSignInCode(supabase, code);
    if (!result.error)
      throw redirectDocument(await nextAfterSignIn(supabase, next), {
        headers,
      });
    return data({ failure: result.error }, { headers });
  }
  return data(
    {
      failure: refused
        ? "Google did not finish signing you in."
        : "That sign-in link is not complete.",
    },
    { headers },
  );
}

export default function AuthCallback({ loaderData }: Route.ComponentProps) {
  return (
    <AuthFrame
      title={
        <>
          Sign-in did <em>not finish</em>
        </>
      }
      lede={`${loaderData.failure} Try again, or sign in with your email and password instead.`}
    >
      <Button asChild variant="rush" size="xl">
        <Link to="/sign-in">Back to sign in</Link>
      </Button>
    </AuthFrame>
  );
}
