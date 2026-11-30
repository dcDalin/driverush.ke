/**
 * `/account/schools`: a learner's driving schools and passes, where a
 * school's invite email sends them. The schools waiting for them (Join goes
 * to that school's checkout; No thanks), the schools they are enrolled with
 * (Leave), and which pass the app loads: the same rows as the account menu.
 * A guest is asked to sign in or sign up first, with the email the school
 * added.
 */
import { data } from "react-router";

import { MyPasses } from "~/components/account/my-passes";
import { MySchool } from "~/components/account/my-school";
import { SiteNav } from "~/components/brand/site-nav";
import { NeedsSignIn } from "~/components/school/signed-out";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";

import type { Route } from "./+types/account-schools";

export function meta() {
  return [
    { title: "Your driving schools | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export async function loader({ request }: Route.LoaderArgs) {
  const { headers, caller } = await getRequestClient(request);
  return data(
    caller.signedIn
      ? { signedIn: true as const, userId: caller.userId }
      : { signedIn: false as const },
    { headers },
  );
}

export default function AccountSchools({ loaderData }: Route.ComponentProps) {
  useRevalidateOnSession();
  return (
    <>
      <SiteNav />
      <main className="mx-auto min-h-screen w-full max-w-xl px-5 pb-24 text-ink sm:px-9">
        {loaderData.signedIn ? (
          <section className="flex flex-col gap-4 py-10">
            <h1 className="font-display text-[28px] font-bold tracking-tight">
              Your driving schools
            </h1>
            <p className="text-[14px] text-ink-2">
              You join a school by getting your pass through it. Each pass
              keeps its own board progress, starting from where you are, and
              only that school sees it.
            </p>
            <MySchool userId={loaderData.userId} page />
            <MyPasses page />
          </section>
        ) : (
          <NeedsSignIn
            title="Your driving schools"
            body="Sign in, or sign up, with the email your school added. Then join it here."
          />
        )}
      </main>
    </>
  );
}
