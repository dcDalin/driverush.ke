/**
 * The school switcher in a school dashboard's top bar (owner, 2026-11-30:
 * people run more than one school). The school open now, and a menu of the
 * others the person runs, invitations waiting for their answer, and "All
 * your schools". The address is what decides the school (`/school/:id`);
 * this only takes them there. Its list is read from `/api/me/places` the
 * first time the menu opens, so a dashboard that is not switched costs
 * nothing extra.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronDownIcon,
  MailIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import { Spinner } from "@workspace/ui/components/ui/spinner";
import * as React from "react";
import { Link, useFetcher } from "react-router";

type Places = {
  staff: boolean;
  schools: {
    id: string;
    name: string;
    role: "owner" | "admin";
    unread: number;
  }[];
  invites: number;
};

const ROLE = { owner: "Owner", admin: "Admin" } as const;

export function SchoolSwitcher({
  schoolId,
  schoolName,
}: {
  schoolId: string;
  schoolName: string;
}) {
  const places = useFetcher<Places>({ key: "me-places" });
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (open && places.state === "idle" && !places.data) {
      void places.load("/api/me/places");
    }
  }, [open, places]);
  const list = places.data;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="max-w-full min-w-0 gap-1.5 px-2 font-semibold text-ink sm:max-w-xs"
          aria-label={`${schoolName}: switch school`}
        >
          <span className="truncate">{schoolName}</span>
          <Icon icon={ChevronDownIcon} size={14} className="shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 max-w-[90vw]">
        <DropdownMenuLabel>Your schools</DropdownMenuLabel>
        {!list ? (
          <div className="flex items-center gap-2 px-2 py-3 text-[13px] text-ink-3">
            <Spinner aria-hidden /> Loading your schools
          </div>
        ) : (
          <>
            {list.schools.map((s) => (
              <DropdownMenuItem key={s.id} asChild>
                <Link
                  to={`/school/${s.id}`}
                  className="flex items-center justify-between gap-2"
                  aria-current={s.id === schoolId ? "page" : undefined}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {s.id === schoolId ? (
                      <Icon icon={CheckIcon} size={14} />
                    ) : (
                      <span aria-hidden className="inline-block w-3.5" />
                    )}
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {s.unread > 0 && s.id !== schoolId ? (
                      <Badge variant="rush" aria-label={`${s.unread} unread`}>
                        {s.unread}
                      </Badge>
                    ) : null}
                    <Badge variant="outline">{ROLE[s.role]}</Badge>
                  </span>
                </Link>
              </DropdownMenuItem>
            ))}
            {list.invites > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link
                    to="/school?all"
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2">
                      <Icon icon={MailIcon} size={14} />
                      Invitations
                    </span>
                    <Badge variant="rush">{list.invites}</Badge>
                  </Link>
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/school?all">All your schools</Link>
            </DropdownMenuItem>
            {list.staff ? (
              <DropdownMenuItem asChild>
                <Link to="/console">The console</Link>
              </DropdownMenuItem>
            ) : null}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
