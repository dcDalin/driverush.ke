/**
 * `/console/economics/categories`: the spend categories, a modal over Unit
 * economics (su only; the database checks again). Each says what it buys
 * (winning accounts or running DriveRush), for whom (learners, schools or
 * shared) and, for spend to win learners, its channel (so channels get a
 * CAC). Archiving hides one from new spend; what was spent still counts.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { EditIcon, PlusIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { data, Link } from "react-router";

import {
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
} from "~/components/console/route-modal";
import {
  type CostCategory,
  listCostCategories,
} from "~/database/console/unit-economics";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { CHANNEL_SAID } from "~/lib/console/unit-economics";
import { useInlineAction } from "~/lib/forms/use-inline-action";

import type { Route } from "./+types/economics-categories";

const HOME = "/console/economics";
const HERE = `${HOME}/categories`;

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok || !gate.su) return data(GATED, { headers });
  return data({ categories: await listCostCategories(supabase) }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

const KIND_SAID: Record<string, string> = {
  acquisition: "Winning accounts",
  running: "Running",
};
const SEGMENT_SAID: Record<string, string> = {
  learners: "Learners",
  schools: "Schools",
  shared: "Shared",
};

function Row({ c, search }: { c: CostCategory; search: string }) {
  const inline = useInlineAction(`cost-category:${c.id}`, HERE);
  const archived = Boolean(c.archived_at);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{c.name}</span>
          {archived ? <Badge variant="outline">Archived</Badge> : null}
        </span>
        <span className="block text-[13px] text-ink-3">
          {KIND_SAID[c.kind] ?? c.kind} · {SEGMENT_SAID[c.segment] ?? c.segment}
          {c.channel
            ? ` · ${CHANNEL_SAID[c.channel as keyof typeof CHANNEL_SAID] ?? c.channel}`
            : ""}
          {` · ${c.entries} entr${c.entries === 1 ? "y" : "ies"}`}
        </span>
      </span>
      <span className="flex gap-1">
        <Button asChild variant="ghost" size="sm" className="rounded-full">
          <Link to={`${HERE}/${c.id}${search}`} preventScrollReset>
            <Icon icon={EditIcon} size={14} />
            Change
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-full"
          isLoading={inline.busy}
          onClick={() =>
            void inline.submit({
              intent: "archive-cost-category",
              id: c.id,
              archived: archived ? "false" : "true",
            })
          }
        >
          {archived ? "Use again" : "Archive"}
        </Button>
      </span>
    </li>
  );
}

export default function EconomicsCategories({
  loaderData,
}: Route.ComponentProps) {
  const closeTo = useCloseTo(HOME);
  const search = closeTo.slice(HOME.length);
  if ("gated" in loaderData) return null;
  const { categories } = loaderData;
  return (
    <RouteModal closeTo={closeTo} label="Unit economics" size="md">
      <RouteModalHeader
        title="Spend categories"
        description="What each spend buys and for whom. Spend to win learners can name a channel, so each channel gets its own CAC."
      />
      <RouteModalBody className="pt-2">
        <ul className="m-0 list-none divide-y divide-line p-0">
          {categories.map((c) => (
            <Row key={c.id} c={c} search={search} />
          ))}
        </ul>
      </RouteModalBody>
      <RouteModalFooter closeTo={closeTo} cancelLabel="Done">
        <Button asChild variant="rush">
          <Link to={`${HERE}/new${search}`} preventScrollReset>
            <Icon icon={PlusIcon} size={16} />
            New category
          </Link>
        </Button>
      </RouteModalFooter>
    </RouteModal>
  );
}
