/**
 * The account pill in the top bar, and its skeleton (owner, 2026-12-05: the
 * profile must never look missing on a slow connection).
 *
 *   - `AccountTrigger`: the learner's picture and first name. Drawn by
 *     `account-button.tsx` while the menu's chunk loads, and by the menu
 *     itself as its popover's trigger, so the swap is invisible.
 *   - `AccountSkeleton`: the same pill, empty, while the browser reads the
 *     session (same height, same width per breakpoint: nothing jumps).
 *   - `personOf`: who to draw, from the wall's profile (`useMe`, in the
 *     server's HTML) or else the browser's session.
 */
import type { User } from "@supabase/supabase-js";
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronDownIcon } from "@workspace/ui/components/icons/icons";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/ui/avatar";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import type { Me } from "~/lib/auth/use-me";
import { whoIs } from "~/lib/auth/who-is";

export type Person = {
  id: string;
  email: string | null;
  fullName: string | null;
  firstName: string;
  initial: string;
  picture: string | null;
};

/** The profile from the wall (onboarded name) or the session's user. */
export function personOf(who: Me | User): Person {
  const fromMe = "username" in who;
  const { fullName, firstName, initial, picture } = fromMe
    ? whoIs({
        email: who.email ?? undefined,
        user_metadata: { full_name: who.fullName, avatar_url: who.avatarUrl },
      })
    : whoIs(who);
  return {
    id: who.id,
    email: who.email ?? null,
    fullName,
    firstName,
    initial,
    picture,
  };
}

/** The pill's frame: shared by the trigger and its skeleton. */
const PILL = "h-10 gap-1.5 rounded-full py-0 pr-3 pl-1 md:max-lg:pr-2";
/**
 * The name hides on a tablet, where the top bar's links are icons, and on
 * the narrowest phones (under 360px), where it would push the bar wider
 * than the screen: the face and the chevron stay.
 */
const NAME =
  "max-w-20 truncate max-[359px]:hidden sm:max-w-24 md:max-lg:hidden";

export function PersonAvatar({
  person,
  className,
  fallbackClassName,
}: {
  person: Person;
  className?: string;
  fallbackClassName?: string;
}) {
  return (
    <Avatar className={className}>
      {person.picture && (
        <AvatarImage src={person.picture} alt="" referrerPolicy="no-referrer" />
      )}
      <AvatarFallback className={fallbackClassName}>
        {person.initial}
      </AvatarFallback>
    </Avatar>
  );
}

export function AccountTrigger({
  person,
  className,
  ...props
}: { person: Person } & React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="paper"
      size="sm"
      aria-label="Your account"
      title={person.email ?? "Your account"}
      className={cn(PILL, className)}
      {...props}
    >
      <PersonAvatar person={person} />
      <span className={NAME}>{person.firstName}</span>
      <Icon icon={ChevronDownIcon} size={14} className="text-ink-3" />
    </Button>
  );
}

/** The pill with nothing in it yet: a face, a name and the chevron's room. */
export function AccountSkeleton({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-busy="true"
      data-slot="account-skeleton"
      className={cn(
        // The paper button's frame (`ui/button.tsx`), size sm.
        "inline-flex shrink-0 raised items-center border border-line bg-surface lip-paper lip-sm",
        PILL,
        className,
      )}
    >
      <span className="sr-only">Loading your account</span>
      {/* On the pill's own surface, so in the line colour to show. */}
      <Skeleton className="size-7 shrink-0 rounded-full bg-line" />
      <Skeleton className="h-3 w-14 rounded-full bg-line max-[359px]:hidden sm:w-16 md:max-lg:hidden" />
      <Skeleton className="size-3.5 rounded-full bg-line" />
    </span>
  );
}
