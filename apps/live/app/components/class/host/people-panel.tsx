import {
  handsUp,
  learners,
  type Person,
  staff as staffOf,
} from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  HandIcon,
  MicIcon,
  MicOffIcon,
  MoreIcon,
  PenIcon,
  SearchIcon,
} from "@workspace/ui/components/icons/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/ui/alert-dialog";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import { Input } from "@workspace/ui/components/ui/input";
import { cn } from "@workspace/ui/lib/utils";
import { memo, useMemo, useState } from "react";

import { useClass } from "~/lib/class/store";
import { useTicker } from "~/lib/class/use-ticker";
import { initials } from "~/lib/names";

import { PanelHeading, SettingRow } from "../setting-row";

/** "just now", "3 min", for how long a hand has been up. */
function waited(since: number, now: number): string {
  const minutes = Math.floor((now - since) / 60_000);
  return minutes < 1 ? "just now" : `${minutes} min`;
}

export function PersonAvatar({
  person,
  className,
}: {
  person: Pick<Person, "name" | "role" | "mic">;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold",
        person.role === "learner"
          ? "bg-paper-3 text-ink-2"
          : "bg-plate-blue text-plate-blue-foreground",
        person.mic &&
          "ring-2 ring-kenya-green ring-offset-2 ring-offset-surface",
        className,
      )}
      aria-hidden
    >
      {initials(person.name)}
    </span>
  );
}

type Perm = keyof Person["perms"];

const ROOM_SWITCHES: { perm: Perm; label: string; hint: string }[] = [
  {
    perm: "speak",
    label: "Learners may unmute",
    hint: "Off: every learner's mic closes and stays closed (the driver keeps theirs).",
  },
  {
    perm: "draw",
    label: "Learners may point and draw",
    hint: "Pen, arrows and circles on the board.",
  },
  {
    perm: "board",
    label: "Learners may move things",
    hint: "Put down, move and take off pieces and labels (not locked ones).",
  },
];

/** What every learner may do, at once: one switch each. */
function RoomSwitches({ everyone }: { everyone: Person[] }) {
  const send = useClass((s) => s.send);
  const holder = useClass((s) => s.room.control.holder);
  if (everyone.length === 0) return null;
  return (
    <section
      aria-label="What every learner may do"
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3"
    >
      {ROOM_SWITCHES.map(({ perm, label, hint }) => {
        // The driver's microphone is the turn's, so it does not count here.
        const counted = everyone.filter(
          (p) => !(perm === "speak" && p.id === holder),
        );
        const on = counted.filter((p) => p.perms[perm]).length;
        const all = counted.length > 0 && on === counted.length;
        return (
          <SettingRow
            key={perm}
            id={`room-${perm}`}
            title={label}
            hint={
              <>
                {on > 0 && !all ? `${on} of ${counted.length} may now. ` : ""}
                {hint}
              </>
            }
            checked={all}
            onChange={(checked) => {
              const change: Partial<Person["perms"]> = { [perm]: checked };
              send({ type: "permit", userId: "all", ...change });
            }}
          />
        );
      })}
    </section>
  );
}

/**
 * Everyone in the class (docs/live/classroom.md, Running the room): the
 * instructors, then the learners, each with what they may do and a menu to
 * change it.
 */
export function PeoplePanel() {
  const people = useClass((s) => s.room.people);
  const send = useClass((s) => s.send);
  const [search, setSearch] = useState("");
  const team = useMemo(() => staffOf(people), [people]);
  const all = useMemo(() => learners(people), [people]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? all.filter((p) => p.name.toLowerCase().includes(q)) : all;
  }, [all, search]);
  const talking = all.filter((p) => p.mic).length;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="relative">
        <Icon
          icon={SearchIcon}
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Find one of ${all.length} learners`}
          aria-label="Find a learner"
          className="pl-9"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
        <RoomSwitches everyone={all.filter((p) => p.connected)} />
        <PanelHeading className="mt-4 mb-1">Instructors</PanelHeading>
        <ul className="mb-3 flex flex-col">
          {team.map((p) => (
            <PersonRow key={p.id} person={p} />
          ))}
        </ul>
        <div className="mb-1 flex items-center justify-between gap-2">
          <PanelHeading>Learners ({all.length})</PanelHeading>
          {talking > 0 ? (
            <Button
              variant="quiet"
              size="sm"
              className="h-7 text-xs"
              onClick={() => send({ type: "mute", userId: "all" })}
            >
              Mute everyone ({talking})
            </Button>
          ) : null}
        </div>
        <ul className="flex flex-col">
          {shown.map((p) => (
            <PersonRow key={p.id} person={p} />
          ))}
          {shown.length === 0 ? (
            <li className="py-6 text-center text-sm text-ink-3">
              {search ? "Nobody by that name." : "No learners yet."}
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

const PersonRow = memo(function PersonRow({ person }: { person: Person }) {
  const me = useClass((s) => s.me);
  const driving = useClass((s) => s.room.control.holder === person.id);
  const turnMinutes = useClass((s) => s.room.turnMinutes);
  const send = useClass((s) => s.send);
  const [removing, setRemoving] = useState<"remove" | "ban" | null>(null);
  const learner = person.role === "learner";
  const permit = (change: Partial<Person["perms"]>) =>
    send({ type: "permit", userId: person.id, ...change });

  return (
    <li
      className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 hover:bg-paper-2"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 48px" }}
    >
      <PersonAvatar person={person} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">
          {person.name}
          {person.id === me ? " (you)" : ""}
        </p>
        <p className="flex flex-wrap items-center gap-1 text-xs text-ink-3">
          {person.role === "host"
            ? "Host"
            : person.role === "cohost"
              ? "Co-host"
              : driving
                ? "Driving"
                : person.perms.speak
                  ? "May speak"
                  : "Listening"}
          {person.perms.draw && learner ? " · may point and draw" : ""}
          {person.perms.board && learner ? " · moves things" : ""}
        </p>
      </div>
      <span className="flex items-center gap-1 text-ink-3">
        {person.away ? (
          <span className="rounded-[3px] bg-amber/15 px-1.5 text-[11px] font-semibold text-amber">
            Away
          </span>
        ) : null}
        {person.hand ? (
          <Icon
            icon={HandIcon}
            size={16}
            className="text-amber"
            aria-label="Hand up"
          />
        ) : null}
        {person.asked ? (
          <Icon icon={CarIcon} size={16} aria-label="Asked to drive" />
        ) : null}
        {person.mic ? (
          <Icon
            icon={MicIcon}
            size={16}
            className="text-kenya-green"
            aria-label="Talking"
          />
        ) : null}
      </span>
      {learner ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-10"
              aria-label={`What ${person.name} may do`}
            >
              <Icon icon={MoreIcon} size={18} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="truncate">
              {person.name}
            </DropdownMenuLabel>
            <DropdownMenuItem
              disabled={driving}
              onSelect={() =>
                send({
                  type: "control.give",
                  userId: person.id,
                  minutes: turnMinutes,
                })
              }
            >
              <Icon icon={CarIcon} />
              Give them the wheel ({turnMinutes} min)
            </DropdownMenuItem>
            {person.hand ? (
              <DropdownMenuItem
                onSelect={() => send({ type: "hand.lower", userId: person.id })}
              >
                <Icon icon={HandIcon} />
                Lower their hand
              </DropdownMenuItem>
            ) : null}
            {person.mic ? (
              <DropdownMenuItem
                onSelect={() => send({ type: "mute", userId: person.id })}
              >
                <Icon icon={MicOffIcon} />
                Turn their microphone off
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={person.perms.speak}
              onCheckedChange={(on) => permit({ speak: on })}
            >
              May speak
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={person.perms.draw}
              onCheckedChange={(on) => permit({ draw: on })}
            >
              <Icon icon={PenIcon} />
              May draw on the board
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={person.perms.board}
              onCheckedChange={(on) => permit({ board: on })}
            >
              May move things on the board
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setRemoving("remove")}>
              Remove from the class
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onSelect={() => setRemoving("ban")}
            >
              Remove and keep out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="size-9" />
      )}
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {removing === "ban"
                ? `Remove ${person.name} and keep them out?`
                : `Remove ${person.name} from the class?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {removing === "ban"
                ? "They leave now and cannot come back into this class. Their school is told."
                : "They leave now. They can come back in if they open the class again."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                send({
                  type: "remove",
                  userId: person.id,
                  ban: removing === "ban",
                })
              }
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
});

/** Raised hands, first up first, each to let speak or lower. */
export function HandsPanel() {
  const people = useClass((s) => s.room.people);
  const send = useClass((s) => s.send);
  const hands = useMemo(() => handsUp(people), [people]);
  const now = useTicker(15_000);
  if (hands.length === 0) {
    return (
      <Empty
        icon={HandIcon}
        title="No hands up"
        text="When a learner raises a hand it shows here, first up first."
      />
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex justify-end">
        <Button
          variant="quiet"
          size="sm"
          className="h-7 text-xs"
          onClick={() => send({ type: "hands.lower" })}
        >
          Lower all
        </Button>
      </div>
      <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
        {hands.map((p, i) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl border border-line bg-surface p-2"
          >
            <span className="w-5 text-center text-sm font-bold text-ink-3">
              {i + 1}
            </span>
            <PersonAvatar person={p} />
            {/* The name keeps its room: on a narrow row the buttons go
                under it rather than squeezing it to a letter. */}
            <div className="min-w-24 flex-1">
              <p className="truncate text-sm font-medium text-ink">{p.name}</p>
              <p className="text-xs text-ink-3">{waited(p.hand!, now)}</p>
            </div>
            <div className="ml-auto flex items-center gap-1">
              {p.perms.speak ? (
                <Badge variant="green">May speak</Badge>
              ) : (
                <Button
                  size="sm"
                  variant="ink"
                  onClick={() => {
                    send({ type: "permit", userId: p.id, speak: true });
                    send({ type: "hand.lower", userId: p.id });
                  }}
                >
                  Let them speak
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => send({ type: "hand.lower", userId: p.id })}
              >
                Lower
              </Button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Empty({
  icon,
  title,
  text,
}: {
  icon: typeof HandIcon;
  title: string;
  text: string;
}) {
  return (
    <div className="m-auto flex max-w-60 flex-col items-center gap-2 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-paper-2 text-ink-3">
        <Icon icon={icon} size={22} />
      </span>
      <p className="font-display font-semibold text-ink">{title}</p>
      <p className="text-sm text-ink-3">{text}</p>
    </div>
  );
}
