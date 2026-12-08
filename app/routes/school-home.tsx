/**
 * `/school`: where a driving school's owner and admins start (owner,
 * 2026-11-30: people work for more than one school, and join each only on
 * their own yes). Invitations come first, each with Accept and Decline; then
 * the schools they run. Someone with one school and nothing to answer goes
 * straight to it; with several, to the one they used last (the `dr_school`
 * cookie the dashboard sets), and "All your schools" (`?all`) lists them.
 */
import { data, Link, redirect } from "react-router";
import { z } from "zod";

import { NeedsSignIn, NothingHere } from "~/components/school/signed-out";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { getMyProfile } from "~/database/profiles/profile";
import {
  acceptMemberInvite,
  declineMemberInvite,
} from "~/database/schools/mutations";
import {
  listMyMemberInvites,
  listMySchools,
  type MyMemberInvite,
} from "~/database/schools/queries";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { originOf, welcomeToTeam } from "~/lib/email/notify.server";
import { formFields } from "~/lib/forms/form-intent";
import {
  dataWithError,
  dataWithSuccess,
  redirectWithSuccess,
} from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { lastSchoolFrom } from "~/lib/school/last-school.server";
import { afterResponse } from "~/lib/server/after-response.server";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/school-home";

export function meta() {
  return [
    { title: "Your driving school | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn)
    return data(
      { signedIn: false as const, schools: [], invites: [] },
      { headers },
    );
  const [schools, invites] = await Promise.all([
    listMySchools(supabase),
    listMyMemberInvites(supabase),
  ]);
  // Nothing to answer, and not asked for the list: straight to a school.
  if (invites.length === 0 && !url.searchParams.has("all")) {
    const last = lastSchoolFrom(request);
    const go =
      schools.length === 1 ? schools[0] : schools.find((s) => s.id === last);
    if (go) throw redirect(`/school/${go.id}`, { headers });
  }
  return data({ signedIn: true as const, schools, invites }, { headers });
}

const AnswerSchema = z.object({
  intent: z.enum(["accept", "decline"]),
  inviteId: IdSchema,
});

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const parsed = AnswerSchema.safeParse(formFields(await request.formData()));
  if (!parsed.success) {
    return dataWithError(
      { ok: false as const },
      "Something is missing. Reload and try again.",
      { status: 400, headers },
    );
  }
  const { intent, inviteId } = parsed.data;
  if (intent === "accept") {
    // Read before the yes: once accepted the invite is no longer listed.
    const invite = (await listMyMemberInvites(supabase)).find(
      (i) => i.id === inviteId,
    );
    const joined = await acceptMemberInvite(supabase, inviteId);
    if (joined.error || !joined.data) {
      return dataWithError(
        { ok: false as const },
        joined.error ?? "That did not work.",
        { headers },
      );
    }
    const schoolId = joined.data;
    if (invite) {
      // The team's welcome, once (owner, 2026-12-08).
      await afterResponse(async () => {
        const me = await getMyProfile(supabase);
        if (!me?.email) return;
        await welcomeToTeam(me.email, invite.id, invite.role, {
          fullName: me.fullName,
          school: invite.schoolName,
          schoolId,
          origin: originOf(),
        });
      });
    }
    return redirectWithSuccess(
      `/school/${joined.data}`,
      "You are in. Welcome to the team.",
      { headers },
    );
  }
  const declined = await declineMemberInvite(supabase, inviteId);
  if (declined.error) {
    return dataWithError({ ok: false as const }, declined.error, { headers });
  }
  return dataWithSuccess(
    { ok: true as const },
    "Declined. The school has been told.",
    { headers },
  );
}

const DAY = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

function Invitation({ invite }: { invite: MyMemberInvite }) {
  const { pending, busy, submit } = useInlineAction(`invite:${invite.id}`);
  const role = invite.role === "owner" ? "owner" : "an admin";
  return (
    <Card className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold">{invite.schoolName}</span>
        <span className="text-[14px] text-ink-2">
          {invite.invitedBy ? `${invite.invitedBy} invites` : "Invites"} you to
          be {role === "owner" ? "its owner" : "one of its admins"}
          {invite.branchNames.length
            ? `, starting at ${invite.branchNames.join(", ")}`
            : ""}
          . Open until {DAY.format(new Date(invite.expiresAt))}.
        </span>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          variant="rush"
          size="sm"
          disabled={busy}
          isLoading={pending === "accept"}
          onClick={() => submit({ intent: "accept", inviteId: invite.id })}
        >
          Accept
        </Button>
        <Button
          variant="paper"
          size="sm"
          disabled={busy}
          isLoading={pending === "decline"}
          onClick={() => submit({ intent: "decline", inviteId: invite.id })}
        >
          Decline
        </Button>
      </div>
    </Card>
  );
}

export default function SchoolHome({ loaderData }: Route.ComponentProps) {
  const { signedIn, schools, invites } = loaderData;
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 pb-24 text-ink sm:px-9">
      {!signedIn ? (
        <NeedsSignIn
          title="Your driving school"
          body="Sign in with the email your school invited to see your invitations, your students and their progress."
        />
      ) : schools.length === 0 && invites.length === 0 ? (
        <NothingHere
          title="No school yet"
          body="This account is not an owner or admin of a driving school. Ask your school's owner to invite your email."
        />
      ) : (
        <div className="flex flex-col gap-8 py-10">
          {invites.length > 0 ? (
            <section
              aria-labelledby="invitations"
              className="flex flex-col gap-3"
            >
              <h1
                id="invitations"
                className="m-0 font-display text-[28px] font-bold tracking-tight"
              >
                {invites.length === 1 ? "An invitation" : "Invitations"}
              </h1>
              <p className="m-0 text-[14px] text-ink-2">
                You join a school only when you accept. Saying no tells the
                school.
              </p>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {invites.map((invite) => (
                  <li key={invite.id}>
                    <Invitation invite={invite} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {schools.length > 0 ? (
            <section
              aria-labelledby="your-schools"
              className="flex flex-col gap-3"
            >
              <h2
                id="your-schools"
                className="m-0 font-display text-[22px] font-bold tracking-tight"
              >
                Your schools
              </h2>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {schools.map((school) => (
                  <li key={school.id}>
                    <Card
                      asChild
                      className="flex-row items-center justify-between px-4 py-3 hover:bg-paper-2"
                    >
                      <Link to={`/school/${school.id}`}>
                        <span className="font-semibold">{school.name}</span>
                        <Badge
                          variant={school.role === "owner" ? "ink" : "outline"}
                        >
                          {school.role}
                        </Badge>
                      </Link>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}
