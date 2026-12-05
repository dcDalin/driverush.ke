/**
 * `/account/schools`: a learner's driving schools and passes, where a
 * school's invite email sends them. The schools waiting for them (Join goes
 * to that school's checkout; No thanks), the schools they are enrolled with
 * (Leave), and which pass the app loads: the same rows as the account menu.
 * A guest is asked to sign in or sign up first, with the email the school
 * added.
 */
import { data } from "react-router";

import {
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import { MyPasses } from "~/components/account/my-passes";
import { MySchool } from "~/components/account/my-school";
import { Streamed } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import { SkeletonGroup, SkeletonRows } from "~/components/ui/skeleton";
import {
  listMyEnrolments,
  listMySchoolInvites,
} from "~/database/learner/school-invites";
import { listMyTracks } from "~/database/learner/tracks";
import { getRequestClient } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/account-schools";

export function meta() {
  return [
    { title: "Your driving schools | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  // The schools and passes stream in with the page (skeleton rows first),
  // instead of being asked for once the page has run.
  const schools = stream(
    Promise.all([
      listMySchoolInvites(supabase),
      listMyEnrolments(supabase, caller.userId),
      listMyTracks(supabase),
    ]).then(([invites, enrolments, tracks]) => ({
      invites,
      enrolments,
      tracks,
    })),
  );
  return data(
    { signedIn: true as const, userId: caller.userId, schools },
    { headers },
  );
}

export default function AccountSchools({ loaderData }: Route.ComponentProps) {
  useRevalidateOnSession();
  const title = (
    <>
      Your driving <em>schools</em>
    </>
  );
  return (
    <AccountPage>
      {loaderData.signedIn ? (
        <>
          <PageHero
            size="md"
            title={title}
            lede="You join a school by getting your pass through it. Each pass keeps its own board progress, starting from where you are, and only that school sees it."
          />
          <AccountColumn>
            <Streamed
              resolve={loaderData.schools}
              fallback={
                <SkeletonGroup label="Loading your schools">
                  <SkeletonRows rows={2} />
                </SkeletonGroup>
              }
            >
              {({ invites, enrolments, tracks }) => (
                <>
                  <MySchool
                    userId={loaderData.userId}
                    page
                    initial={{ invites, enrolments }}
                  />
                  <MyPasses page initial={tracks} />
                </>
              )}
            </Streamed>
          </AccountColumn>
        </>
      ) : (
        <AccountSignIn
          title={title}
          body="Sign in, or sign up, with the email your school added. Then join it here."
        />
      )}
    </AccountPage>
  );
}
