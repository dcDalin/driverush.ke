/**
 * The signed-in account menu: the learner's picture and first name in the
 * top bar, and under it who they are, schools waiting for them, their
 * course, their pass, the schools they run and the console, and sign-out.
 * Its own chunk (`account-button.tsx` loads it once someone is signed in):
 * the popover and its positioning code are about 15 KB compressed that
 * most visitors, guests, never need.
 *
 * Its two reads (`/api/me/places`, `/api/me/school-invites`) start on the
 * first sign of intent (a pointer over the pill, focus, a press) through
 * keyed fetchers held here, so the answer is often in before the menu
 * opens and stays for the next opening. Each answer is also kept on the
 * phone (`~/lib/auth/menu-kept`): the menu draws the last one at once, so
 * nothing shifts; only a first opening on a phone shows skeletons.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import * as React from "react";
import { useFetcher } from "react-router";
import { toast } from "sonner";

import { ThemeSwitch } from "~/components/brand/theme-switch";
import { keepMenu } from "~/lib/auth/menu-kept";
import { signOut } from "~/lib/auth/session";
import type { loader as placesLoader } from "~/routes/api/me.places";
import type { loader as invitesLoader } from "~/routes/api/me.school-invites";

import { AccountTrigger, type Person, PersonAvatar } from "./account-trigger";
import { MyPasses } from "./my-passes";
import { MyPlaces, PLACES_PATH, placesKey } from "./my-places";
import { MySchool, SCHOOL_INVITES_PATH, schoolInvitesKey } from "./my-school";

/**
 * Starts the menu's reads once; the menu's rows share them by key. Every
 * answer is kept on the phone for the next opening.
 */
function useWarmMenu(userId: string) {
  const places = useFetcher<typeof placesLoader>({ key: placesKey(userId) });
  const invites = useFetcher<typeof invitesLoader>({
    key: schoolInvitesKey(userId),
  });
  React.useEffect(() => {
    if (places.data) keepMenu(userId, "places", places.data);
  }, [userId, places.data]);
  React.useEffect(() => {
    if (invites.data) keepMenu(userId, "schools", invites.data);
  }, [userId, invites.data]);
  return () => {
    // Never offline: a fetcher's failed load would take the page down.
    if (!navigator.onLine) return;
    if (places.state === "idle" && !places.data) places.load(PLACES_PATH);
    if (invites.state === "idle" && !invites.data)
      invites.load(SCHOOL_INVITES_PATH);
  };
}

export default function AccountMenu({
  person,
  defaultOpen = false,
}: {
  person: Person;
  /** Tapped while this chunk was on its way: open at once. */
  defaultOpen?: boolean;
}) {
  const [menuOpen, setMenuOpen] = React.useState(defaultOpen);
  const warm = useWarmMenu(person.id);

  React.useEffect(() => {
    if (menuOpen) warm();
    // Only when the menu opens (a keyboard opening, or tapped early).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen]);

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger asChild>
        <AccountTrigger
          person={person}
          onPointerEnter={warm}
          onPointerDown={warm}
          onFocus={warm}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="w-76 rounded-3xl p-5 shadow-lg"
      >
        <div className="mb-3 flex items-center gap-3 border-b border-line pb-4">
          <PersonAvatar
            person={person}
            className="size-10"
            fallbackClassName="text-[16px]"
          />
          <div className="min-w-0">
            <p className="m-0 truncate font-display text-[15px] font-bold text-ink">
              {person.fullName ?? "Signed in"}
            </p>
            <p className="m-0 truncate text-[12.5px] text-ink-3">
              {person.email}
            </p>
          </div>
        </div>
        <MyPasses />
        <MySchool userId={person.id} onGo={() => setMenuOpen(false)} />
        <MyPlaces userId={person.id} onGo={() => setMenuOpen(false)} />
        <div className="mb-3 flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="text-[13px] font-medium text-ink-2">Theme</span>
          <ThemeSwitch />
        </div>
        <Button
          type="button"
          variant="paper"
          size="sm"
          className="w-full rounded-full"
          onClick={async () => {
            setMenuOpen(false);
            const { flushProgress } = await import("~/lib/progress/sync");
            await flushProgress();
            await signOut();
            toast("You are signed out.");
          }}
        >
          Sign out
        </Button>
      </PopoverContent>
    </Popover>
  );
}
