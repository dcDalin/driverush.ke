/**
 * The console's smaller panels: a school's sponsorship periods and the
 * staff list (su only; "Add staff" is the `staff/grant` modal route). Server forms use `useServerForm`, one-tap changes
 * `useInlineAction`.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";

import type {
  ConsoleSponsorship,
  StaffMember,
} from "~/database/console/queries";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { kenyaDates } from "~/lib/kenya-dates";

function kenyaToday(now = Date.now()) {
  return new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** A period's day as the rest of the console writes it: "29 Oct 2026". */
const DAY = kenyaDates({
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const day = (date: string) => DAY.format(new Date(`${date}T00:00:00Z`));

function currentSponsorship(list: ConsoleSponsorship[]) {
  const today = kenyaToday();
  return (
    list.find(
      (p) => p.starts_on <= today && (p.ends_on === null || p.ends_on >= today),
    ) ?? null
  );
}

export function Sponsorships({
  schoolId,
  sponsorships,
}: {
  schoolId: string;
  sponsorships: ConsoleSponsorship[];
}) {
  const current = currentSponsorship(sponsorships);
  const end = useInlineAction(`sponsorship:${current?.id ?? schoolId}`);
  const others = sponsorships.filter((p) => p.id !== current?.id);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {current ? "Sponsoring now" : "Not sponsoring"}
            {current ? <Badge variant="blue">named on the site</Badge> : null}
          </CardTitle>
          <CardDescription>
            While a sponsorship runs and the school has a live livery, its logo
            is in the row of the board's schools (the footer, home, About and
            the board page) and its page names it as a sponsor. Its cars show
            only to its own learners: everyone else's cars are promotions.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3 text-[14px]">
          {current ? (
            <>
              <span>
                Since {day(current.starts_on)}
                {current.ends_on
                  ? `, until ${day(current.ends_on)}`
                  : ", no end set"}
                {current.note ? ` (${current.note})` : ""}
              </span>
              <Button
                type="button"
                size="sm"
                variant="paper"
                isLoading={end.busy}
                onClick={() =>
                  end.submit({
                    intent: "end-sponsorship",
                    sponsorshipId: current.id,
                  })
                }
              >
                End today
              </Button>
            </>
          ) : (
            <span className="text-ink-3">
              Not named on the site. Its own learners still see its cars.
            </span>
          )}
        </CardContent>
      </Card>
      {others.length > 0 ? (
        <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 text-[14px] shadow-[0_3px_0_0_var(--color-paper-lip)]">
          {others.map((p) => (
            <li key={p.id} className="flex flex-wrap gap-x-3 px-5 py-3">
              <span className="font-semibold">
                {day(p.starts_on)} to{" "}
                {p.ends_on ? day(p.ends_on) : "no end set"}
              </span>
              {p.note ? <span className="text-ink-3">{p.note}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Today in Kenya, `YYYY-MM-DD`: a new sponsorship's first day. */
export { kenyaToday };

export function StaffList({
  staff,
  me,
  waiting = false,
}: {
  staff: StaffMember[];
  me: string;
  /**
   * The emails are still being read (owner, 2026-12-05): each row and its
   * role are drawn for real, the email a bar and "Revoke" held still.
   */
  waiting?: boolean;
}) {
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      {staff.map((s) => (
        <StaffRow
          key={`${s.userId}-${s.role}`}
          member={s}
          isMe={s.userId === me}
          waiting={waiting}
        />
      ))}
    </ul>
  );
}

function StaffRow({
  member,
  isMe,
  waiting,
}: {
  member: StaffMember;
  isMe: boolean;
  waiting: boolean;
}) {
  const { busy, submit } = useInlineAction(
    `staff:${member.userId}:${member.role}`,
  );
  return (
    <li className="flex items-center justify-between gap-3 px-5 py-3.5">
      {/* A long email wraps; "Revoke" keeps its place on a phone. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {waiting ? (
          <span className="dr-skeleton min-w-0 rounded-full bg-line box-decoration-clone font-semibold break-all text-transparent">
            staff.name@driverush.ke
          </span>
        ) : (
          <span className="min-w-0 font-semibold break-all">
            {member.email}
          </span>
        )}
        <Badge variant={member.role === "driverush_su" ? "ink" : "outline"}>
          {member.role === "driverush_su" ? "su" : "admin"}
        </Badge>
      </div>
      {!(isMe && member.role === "driverush_su") &&
        (waiting || member.email) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="shrink-0"
            disabled={waiting}
            isLoading={busy}
            onClick={() =>
              submit({
                intent: "revoke-role",
                email: member.email!,
                role: member.role,
              })
            }
          >
            Revoke
          </Button>
        )}
    </li>
  );
}
