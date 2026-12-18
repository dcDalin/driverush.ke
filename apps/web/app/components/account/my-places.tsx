/**
 * The account menu's way into the rest of DriveRush (owner, 2026-11-26): the
 * learner's own course (the course map, `/learn`: every level and lesson
 * and how far they are; owner, 2026-11-28 and 2026-12-03), their pass, the leaderboards, their invite link and their settings (owner, 2026-12-03), the
 * schools they own or help run, and the console for staff. The places come from `/api/me/places` through a keyed fetcher, the
 * pass from the entitlement the menu already has.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronRightIcon,
  GridIcon,
  MailIcon,
  PeopleIcon,
  RoadIcon,
  SettingsIcon,
  StarIcon,
  TrophyIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import * as React from "react";
import { Link, useFetcher } from "react-router";

import { useEntitlement } from "~/lib/auth/entitlement";
import { keptMenu } from "~/lib/auth/menu-kept";
import { kenyaDates } from "~/lib/kenya-dates";
import type { loader } from "~/routes/api/me.places";

export const PLACES_PATH = "/api/me/places";

type Places = NonNullable<ReturnType<typeof useFetcher<typeof loader>>["data"]>;

/** Keyed by the person, so another sign-in on the same page never shows
 * the last person's schools or console (the account menu warms it). */
export const placesKey = (userId: string) => `my-places:${userId}`;

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
});

function Place({
  to,
  icon,
  children,
  badge,
  onGo,
}: {
  to: string;
  icon: typeof GridIcon;
  children: React.ReactNode;
  badge?: string;
  onGo: () => void;
}) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className="w-full justify-start gap-2.5 rounded-xl px-2.5"
    >
      <Link to={to} onClick={onGo} prefetch="intent">
        <Icon icon={icon} size={16} />
        <span className="min-w-0 flex-1 truncate text-left">{children}</span>
        {badge ? <Badge variant="outline">{badge}</Badge> : null}
        <Icon icon={ChevronRightIcon} size={14} className="text-ink-3" />
      </Link>
    </Button>
  );
}

/** A place's row before it is known: its icon, its words, its chevron. */
function PlaceSkeleton() {
  return (
    <div aria-hidden className="flex h-9 items-center gap-2.5 px-2.5">
      <Skeleton className="size-4 rounded-md bg-line" />
      <Skeleton className="h-3 w-32 rounded-full bg-line" />
      <Skeleton className="ml-auto size-3.5 rounded-full bg-line" />
    </div>
  );
}

export function MyPlaces({
  userId,
  onGo,
}: {
  userId: string;
  onGo: () => void;
}) {
  const entitlement = useEntitlement();
  const places = useFetcher<typeof loader>({ key: placesKey(userId) });
  // The last answer this phone had (the menu keeps each one), drawn at once.
  const [kept] = React.useState(() => keptMenu<Places>(userId, "places"));
  const answer = places.data ?? kept;

  React.useEffect(() => {
    // Never offline: a fetcher's failed load would take the page down.
    if (!navigator.onLine) return;
    if (places.state === "idle" && !places.data) places.load(PLACES_PATH);
  }, [places]);

  // Never asked on this phone and still on its way (a first opening): a
  // skeleton where its rows will be, not a "Get the full course" that
  // turns into the pass later.
  const loading = !answer && places.state === "loading";

  const schools = answer?.schools ?? [];
  const invites = answer?.invites ?? 0;
  const staff = answer?.staff ?? false;
  const staffSignInAgain = answer?.staffSignInAgain ?? false;
  const pass = entitlement?.full_access ? entitlement.pass_ends_at : null;
  const offerPass = !pass;

  return (
    <nav
      aria-label="Your places"
      className="mb-3 flex flex-col gap-1 border-b border-line pb-3"
    >
      <Place to="/learn" icon={RoadIcon} onGo={onGo}>
        Your course
      </Place>
      <Place to="/leaderboard" icon={TrophyIcon} onGo={onGo}>
        Leaderboards
      </Place>
      {/* Learner invites (owner, 2026-12-03): a friend's pass earns days. */}
      <Place to="/account/invites" icon={PeopleIcon} onGo={onGo}>
        Invite friends
      </Place>
      {!entitlement && loading ? (
        <SkeletonGroup label="Loading your pass">
          <PlaceSkeleton />
        </SkeletonGroup>
      ) : pass ? (
        <p className="m-0 flex items-center gap-2.5 px-2.5 py-1 text-[13px] text-ink-2">
          <Icon icon={StarIcon} size={16} className="text-amber" />
          Full course until {DATE.format(new Date(pass))}
        </p>
      ) : offerPass ? (
        <Place to="/pass" icon={StarIcon} onGo={onGo}>
          Get the full course
        </Place>
      ) : null}
      {/* The schools they run (owner, 2026-11-30: often more than one), and
          invitations waiting for their answer. */}
      {/* Never asked on this phone yet: no row held for schools or the
          console, which nearly every learner has none of (a held row would
          vanish); once answered, the kept answer draws them at once. */}
      {schools.map((school) => (
        <Place
          key={school.id}
          to={`/school/${school.id}`}
          icon={GridIcon}
          badge={school.role}
          onGo={onGo}
        >
          {school.name}
        </Place>
      ))}
      {invites > 0 ? (
        <Place
          to="/school?all"
          icon={MailIcon}
          badge={String(invites)}
          onGo={onGo}
        >
          {invites === 1 ? "A school invites you" : "Schools invite you"}
        </Place>
      ) : null}
      <Place to="/account/settings" icon={SettingsIcon} onGo={onGo}>
        Your settings
      </Place>
      {staff || staffSignInAgain ? (
        <Place
          to="/console"
          icon={SettingsIcon}
          badge={staffSignInAgain ? "sign in again" : undefined}
          onGo={onGo}
        >
          DriveRush console
        </Place>
      ) : null}
    </nav>
  );
}
