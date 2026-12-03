/**
 * Where Google sends a learner back after they sign in (`/auth/callback`).
 * The browser's Supabase client swaps the code in the address for a session
 * while it starts; this page waits for that, then carries on to `next`.
 */
import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { TrafficLoader } from "~/components/brand/traffic-loader";
import { PageHero } from "~/components/page/page-hero";
import { Button } from "~/components/ui/button";
import { privatePage } from "~/lib/auth/private-page.server";
import { safeNext } from "~/lib/auth/safe-next";
import { sessionReady } from "~/lib/auth/session";

import type { Route } from "./+types/auth-callback";

/** The address carries a sign-in code: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export function meta() {
  return [
    { title: "Signing in | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export default function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const failed = params.get("error_description") ?? params.get("error");
  const next = safeNext(params.get("next"));

  React.useEffect(() => {
    if (failed) return;
    let live = true;
    void sessionReady().then((state) => {
      if (!live) return;
      if (state.status === "signed-in") toast.success("You are signed in.");
      navigate(next, { replace: true });
    });
    return () => {
      live = false;
    };
  }, [failed, navigate, next]);

  if (failed) {
    return (
      <main className="flex min-h-[60vh] flex-col justify-center text-ink">
        <PageHero
          size="md"
          title={
            <>
              Sign-in did <em>not finish</em>
            </>
          }
          lede="Try again, or sign in with your email and password instead."
          actions={
            <Button asChild variant="rush" size="lg" className="rounded-full">
              <Link to={next}>Go back</Link>
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <main className="grid min-h-[60vh] place-items-center">
      <TrafficLoader size="md" aria-label="Signing you in" />
    </main>
  );
}
