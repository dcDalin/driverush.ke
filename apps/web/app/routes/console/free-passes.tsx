/**
 * `/console/free-passes`: the free passes the DriveRush su emails to people
 * trying DriveRush before they bring schools on (owner, 2026-12-18), su
 * only. One email each: DriveRush emails it, and only an account with that
 * confirmed email starts it (`/free-pass/:inviteId`), as free time on their
 * own track. The list says where each one is (waiting, expired, accepted,
 * withdrawn) and who took it up; "Email again" is one tap, sending one
 * (`free-passes/new`) and withdrawing one (`free-passes/:inviteId/withdraw`)
 * are modal routes over the page.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { data, Link, Outlet } from "react-router";

import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { NothingHere } from "~/components/school/signed-out";
import {
  type FreePassRow,
  type FreePassState,
  listFreePasses,
} from "~/database/billing/free-passes";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { kenyaDates } from "~/lib/kenya-dates";

import type { Route } from "./+types/free-passes";

export const FREE_PASSES = "/console/free-passes";

export function meta() {
  return [
    { title: "Free passes | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok) return data(GATED, { headers });
  if (!gate.su) return data({ su: false as const }, { headers });
  const passes = await listFreePasses(supabase);
  return data({ su: true as const, passes }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

const DAY = kenyaDates({
  timeZone: "Africa/Nairobi",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const day = (iso: string) => DAY.format(new Date(iso));

const STATE: Record<
  FreePassState,
  { label: string; variant: "green" | "amber" | "outline" }
> = {
  waiting: { label: "Waiting", variant: "amber" },
  expired: { label: "Expired", variant: "outline" },
  accepted: { label: "Started", variant: "green" },
  withdrawn: { label: "Withdrawn", variant: "outline" },
};

const monthsSaid = (n: number) => (n === 1 ? "1 month" : `${n} months`);

export default function ConsoleFreePasses({
  loaderData,
}: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (!loaderData.su) {
    return (
      <NothingHere
        title="Su only"
        body="Only a DriveRush su sees and sends free passes."
      />
    );
  }
  const { passes } = loaderData;
  const count = (state: FreePassState) =>
    passes.filter((p) => p.state === state).length;
  return (
    <>
      <PageHeader
        title="Free passes"
        description="Months of the whole course for people trying DriveRush before they bring schools on. Each goes to one email, and only that email can start it. They count as learners like anyone else."
        actions={
          <Button asChild variant="rush">
            <Link to={`${FREE_PASSES}/new`} preventScrollReset>
              <Icon icon={PlusIcon} size={18} />
              Send a free pass
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile
          label="Waiting"
          value={count("waiting")}
          note="Sent, not started yet. Open 7 days from the last send."
        />
        <StatTile
          label="Started"
          value={count("accepted")}
          note="Testers using their free months."
        />
        <StatTile
          label="Expired"
          value={count("expired")}
          note="Not started in time. Email one again to reopen it."
        />
      </div>

      <Section
        title="Every free pass"
        description="Newest first. A started one links to the learner."
      >
        <FreePassList passes={passes} />
      </Section>
      <Outlet />
    </>
  );
}

function FreePassList({ passes }: { passes: FreePassRow[] }) {
  if (passes.length === 0) {
    return (
      <p className="m-0 rounded-2xl border border-line bg-surface px-5 py-4 text-[14.5px] text-ink-3">
        No free passes yet. Send one to someone who wants to try DriveRush.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-2xl border border-line bg-surface p-0">
      {passes.map((p) => (
        <FreePassItem key={p.invite_id} pass={p} />
      ))}
    </ul>
  );
}

function FreePassItem({ pass: p }: { pass: FreePassRow }) {
  const inline = useInlineAction(`free-pass:${p.invite_id}`, FREE_PASSES);
  const state = STATE[p.state];
  const open = p.state === "waiting" || p.state === "expired";
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 font-semibold break-all text-ink">
          {p.full_name ? `${p.full_name} · ` : ""}
          {p.email}
          <Badge variant={state.variant}>{state.label}</Badge>
        </span>
        <span className="text-[13.5px] break-words text-ink-3">
          {monthsSaid(p.months)}: {p.note}
        </span>
        <span className="text-[13px] text-ink-3">
          {p.state === "accepted" && p.closed_at ? (
            <>
              Started {day(p.closed_at)}
              {p.pass_ends_at ? `, free until ${day(p.pass_ends_at)}` : ""}
              {p.accepted_by ? (
                <>
                  {" · "}
                  <Link
                    to={`/console/learners/${p.accepted_by}`}
                    className="font-medium text-ink underline-offset-4 hover:underline"
                  >
                    {p.accepted_by_name ?? "See the learner"}
                  </Link>
                </>
              ) : null}
            </>
          ) : p.state === "withdrawn" && p.closed_at ? (
            `Withdrawn ${day(p.closed_at)}`
          ) : p.state === "waiting" ? (
            `Sent ${day(p.last_sent_at)}${p.sent_count > 1 ? ` (${p.sent_count} times)` : ""}, open until ${day(p.expires_at)}`
          ) : (
            `Sent ${day(p.last_sent_at)}, ran out ${day(p.expires_at)}`
          )}
          {p.invited_by_name ? ` · by ${p.invited_by_name}` : ""}
        </span>
      </div>
      {open ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="paper"
            size="sm"
            disabled={inline.busy}
            isLoading={inline.pending === "resend-free-pass"}
            onClick={() =>
              void inline.submit({
                intent: "resend-free-pass",
                inviteId: p.invite_id,
              })
            }
          >
            Email again
          </Button>
          <Button asChild variant="paper" size="sm">
            <Link
              to={`${FREE_PASSES}/${p.invite_id}/withdraw`}
              preventScrollReset
            >
              Withdraw
            </Link>
          </Button>
        </div>
      ) : null}
    </li>
  );
}
