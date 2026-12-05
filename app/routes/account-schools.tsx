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
import { MySchool, MySchoolSkeleton } from "~/components/account/my-school";
import { Streamed } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import {
  listMyEnrolments,
  listMySchoolInvites,
} from "~/database/learner/school-invites";
import { listMyTracks } from "~/database/learner/tracks";
import { KeepMenu, useKeptMenu } from "~/lib/auth/menu-kept";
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
  // The passes are quick: with the frame, so "Your passes" draws at once.
  // The schools (invites, enrolments) stream in behind their place: the
  // answer this phone kept last time, else a skeleton (owner, 2026-12-05).
  const tracks = await listMyTracks(supabase);
  const schools = stream(
    Promise.all([
      listMySchoolInvites(supabase),
      listMyEnrolments(supabase, caller.userId),
    ]).then(([invites, enrolments]) => ({ invites, enrolments })),
  );
  return data(
    { signedIn: true as const, userId: caller.userId, tracks, schools },
    { headers },
  );
}

/** The schools' answer: the same as the account menu's (`/api/me/school-invites`). */
type Schools = {
  invites: Awaited<ReturnType<typeof listMySchoolInvites>>;
  enrolments: Awaited<ReturnType<typeof listMyEnrolments>>;
};

/**
 * The schools' place while they stream: the answer this phone kept (the
 * account menu keeps the same one, `~/lib/auth/menu-kept`), drawn at once
 * on a move from another page; else a skeleton of the empty card.
 */
function SchoolsHeld({ userId }: { userId: string }) {
  const kept = useKeptMenu<Schools>(userId, "schools");
  return kept ? (
    <MySchool userId={userId} page initial={kept} />
  ) : (
    <MySchoolSkeleton />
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
              fallback={<SchoolsHeld userId={loaderData.userId} />}
            >
              {(answer) => (
                <>
                  <KeepMenu
                    userId={loaderData.userId}
                    part="schools"
                    value={answer}
                  />
                  <MySchool userId={loaderData.userId} page initial={answer} />
                </>
              )}
            </Streamed>
            <MyPasses page initial={loaderData.tracks} />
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
