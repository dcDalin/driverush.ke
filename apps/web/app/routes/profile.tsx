/**
 * A learner's profile, `/<username>` (owner, 2026-12-04), opened from a
 * leaderboard row. Public: their name, @username, since when, points, their
 * places this week and all time, their school, and their practice (minutes
 * on the sign trainers and the theory drill, signs named, drill answers).
 * Private: a lock and "This profile is private" (their own schools and DriveRush staff still
 * see it in full; `private.can_see_learner`). Your own has "Edit profile".
 *
 * Outside the wall in `routes.ts`, so an address no route knows and no
 * username could be (a dot, a dash, a reserved word) is a plain 404; one
 * that could be a username asks for sign-in like any product page. Never
 * indexed, never cached.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  EditIcon,
  LockIcon,
  SchoolIcon,
  TrophyIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/ui/avatar";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { data, Link } from "react-router";

import { ACCOUNT_CARD, AccountColumn } from "~/components/account/account-page";
import { PageHero } from "~/components/page/page-hero";
import { getProfileByUsername } from "~/database/profiles/profile";
import { readSignedIn } from "~/lib/auth/gate.server";
import { privatePage } from "~/lib/auth/private-page.server";
import { kenyaDate } from "~/lib/kenya-dates";
import { formatPoints, pointsWord } from "~/lib/leaderboard/points";
import type { SiteHandle } from "~/lib/nav";
import { normalizeUsername, usernameProblem } from "~/lib/profile/username";

import type { Route } from "./+types/profile";

export const middleware: Route.MiddlewareFunction[] = [privatePage];

export const handle: SiteHandle = { footer: false };

export function meta({ loaderData }: Route.MetaArgs) {
  const name = loaderData?.profile.username;
  return [
    { title: name ? `@${name} | DriveRush` : "Profile | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url, params }: Route.LoaderArgs) {
  const asked = normalizeUsername(params.username);
  // Not a username anyone could have: an address nothing answers.
  if (usernameProblem(asked)) throw data("Not found", { status: 404 });
  const { supabase, headers } = await readSignedIn(request, url);
  const profile = await getProfileByUsername(supabase, asked);
  if (!profile) throw data("Not found", { status: 404, headers });
  return data({ profile }, { headers });
}

function initials(name: string | null, username: string) {
  const words = (name ?? username).trim().split(/\s+/);
  return (
    (words[0]?.[0] ?? "") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={cn(ACCOUNT_CARD, "flex flex-col gap-1 p-4", className)}>
      <span className="text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
        {label}
      </span>
      <span className="font-mono text-[22px] font-bold text-ink tabular-nums">
        {value}
      </span>
    </div>
  );
}

export default function Profile({ loaderData }: Route.ComponentProps) {
  const { profile } = loaderData;

  if (!profile.visible) {
    return (
      <main className="min-h-screen w-full pb-10 text-ink">
        <AccountColumn>
          <section
            className={cn(
              ACCOUNT_CARD,
              "mt-10 flex flex-col items-center gap-3 px-6 py-12 text-center",
            )}
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-paper-2 text-ink-3">
              <Icon icon={LockIcon} size={28} />
            </span>
            <h1 className="m-0 font-display text-[22px] font-bold text-ink">
              @{profile.username}
            </h1>
            <p className="m-0 max-w-xs text-[15px] text-ink-3">
              This profile is private. Its owner chose to keep their name and
              progress to themselves.
            </p>
            <Button asChild variant="paper" className="mt-2 rounded-full px-6">
              <Link to="/leaderboard">Back to the leaderboards</Link>
            </Button>
          </section>
        </AccountColumn>
      </main>
    );
  }

  const since = profile.memberSince
    ? kenyaDate(new Date(profile.memberSince), {
        month: "long",
        year: "numeric",
      })
    : null;
  return (
    <main className="min-h-screen w-full pb-10 text-ink">
      <PageHero
        size="md"
        className="pt-6 pb-6 sm:pt-12 sm:pb-8"
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            @{profile.username}
            {profile.isPrivate ? (
              <Icon icon={LockIcon} size={13} aria-label="Private profile" />
            ) : null}
          </span>
        }
        title={profile.fullName ?? `@${profile.username}`}
        lede={since ? `Learning on DriveRush since ${since}.` : undefined}
        actions={
          profile.isMe ? (
            <Button asChild variant="paper" className="rounded-full px-6">
              <Link to="/account/settings">
                <Icon icon={EditIcon} size={16} />
                Edit profile
              </Link>
            </Button>
          ) : undefined
        }
      >
        <Avatar className="mx-auto size-20">
          {profile.avatarUrl ? (
            <AvatarImage src={profile.avatarUrl} alt="" />
          ) : null}
          <AvatarFallback className="text-[24px] font-bold">
            {initials(profile.fullName, profile.username)}
          </AvatarFallback>
        </Avatar>
      </PageHero>
      <AccountColumn>
        {profile.isMe && profile.isPrivate ? (
          <p className="m-0 text-center text-[13.5px] text-ink-3">
            Your profile is private: other learners see a lock, not this page.
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Points" value={`${formatPoints(profile.points)}`} />
          <Stat
            label="This week"
            value={`${formatPoints(profile.weekPoints)}`}
          />
          <Stat
            label="Place this week"
            value={profile.weekRank ? `#${profile.weekRank}` : "Not yet"}
          />
          <Stat
            label="Place all time"
            value={profile.rank ? `#${profile.rank}` : "Not yet"}
          />
        </div>
        {/* Practice on the trainers (owner, 2026-12-13): the practice
            board's minutes, signs named and drill questions answered. */}
        <div className="grid grid-cols-2 gap-3">
          <Stat
            label="Practice"
            value={`${formatPoints(profile.practiceMinutes)} min`}
            className="col-span-2"
          />
          <Stat label="Signs named" value={formatPoints(profile.signsGraded)} />
          <Stat
            label="Drill answers"
            value={formatPoints(profile.drillAnswered)}
          />
        </div>
        <section className={cn(ACCOUNT_CARD, "flex items-center gap-3 p-4")}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-paper-2 text-ink-3">
            <Icon icon={profile.school ? SchoolIcon : TrophyIcon} size={18} />
          </span>
          <span className="min-w-0 flex-1 text-[14.5px] text-ink-2">
            {profile.school
              ? `Learning with ${profile.school}.`
              : `${formatPoints(profile.points)} ${pointsWord(profile.points)} on their own.`}
          </span>
          <Button asChild variant="quiet" size="sm">
            <Link to="/leaderboard">Leaderboards</Link>
          </Button>
        </section>
      </AccountColumn>
    </main>
  );
}
