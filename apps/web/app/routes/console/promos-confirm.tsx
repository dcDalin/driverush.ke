/**
 * `/console/promos/:promoId/:verb`: archive, restore or delete one
 * promotion, a confirm over its list. Archiving switches it off and keeps
 * it in the records; only one never switched on can be deleted (the
 * database refuses the rest).
 */
import { data } from "react-router";

import {
  CloseTo,
  ConfirmModal,
  useCloseTo,
} from "~/components/console/route-modal";
import { getPromo } from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { promoAction } from "~/lib/promos/action.server";

import type { Route } from "./+types/promos-confirm";

const VERBS = {
  archive: {
    intent: "archive-promo",
    title: "Archive this promotion?",
    body: "It goes off at once and stays in the records. You can restore it later.",
    confirm: "Archive",
  },
  restore: {
    intent: "restore-promo",
    title: "Restore this promotion?",
    body: "It comes back switched off. Switch it on when it should show.",
    confirm: "Restore",
  },
  delete: {
    intent: "delete-promo",
    title: "Delete this promotion?",
    body: "It has never been on, so it goes for good, with its pictures' record. This cannot be undone.",
    confirm: "Delete",
  },
} as const;

export function meta() {
  return [
    { title: "Promotion | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const promo = await getPromo(supabase, params.promoId);
  return data(
    { promo: promo ? { id: promo.id, title: promo.title } : null },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

export default function PromoConfirm({
  loaderData,
  params,
}: Route.ComponentProps) {
  const list = useCloseTo("/console/promos");
  if ("gated" in loaderData) return null;
  const verb = VERBS[params.verb as keyof typeof VERBS];
  const promo = loaderData.promo;
  if (!verb || !promo) return <CloseTo to={list} />;
  // A deleted promotion has no page to go back to.
  const closeTo = params.verb === "delete" ? list : closeToFor(promo.id, list);
  return (
    <ConfirmModal
      here={`/console/promos/${promo.id}/${params.verb}`}
      closeTo={closeTo}
      label={promo.title}
      title={verb.title}
      body={verb.body}
      confirm={verb.confirm}
      fields={{ intent: verb.intent, promoId: promo.id }}
    />
  );
}

/** Back to the promotion's own modal, keeping the list's filters. */
function closeToFor(promoId: string, list: string) {
  const search = list.includes("?") ? list.slice(list.indexOf("?")) : "";
  return `/console/promos/${promoId}${search}`;
}
