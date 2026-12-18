import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowOutIcon,
  HomeIcon,
  SignOutIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/ui/avatar";
import { Button } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import { useState } from "react";
import { Link } from "react-router";

import { signOut } from "~/database/profile";
import { getSupabase } from "~/database/supabase";
import { initials } from "~/lib/names";
import { useSignedIn } from "~/lib/use-signed-in";

/** Who is signed in, their classes, DriveRush, and signing out of both sites. */
export function AccountMenu() {
  const { me, env } = useSignedIn();
  const [leaving, setLeaving] = useState(false);

  async function leave() {
    setLeaving(true);
    await signOut(getSupabase(env));
    window.location.assign(env.MAIN_ORIGIN);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label={`Account: ${me.name}`}
        >
          <Avatar className="size-9">
            {me.avatarUrl ? <AvatarImage src={me.avatarUrl} alt="" /> : null}
            <AvatarFallback>{initials(me.name)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-medium">{me.name}</span>
          {me.username ? (
            <span className="truncate text-xs font-normal text-ink-3">
              @{me.username}
            </span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/">
            <Icon icon={HomeIcon} size={18} />
            My classes
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={`${env.MAIN_ORIGIN}/home`}>
            <Icon icon={ArrowOutIcon} size={18} />
            DriveRush
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={leaving}
          onSelect={(event) => {
            event.preventDefault();
            void leave();
          }}
        >
          <Icon icon={SignOutIcon} size={18} />
          {leaving ? "Signing out" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
