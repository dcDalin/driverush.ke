/**
 * `/console/promos/advertisers/:advertiserId/:verb`: archive or restore an
 * advertiser. Archiving switches every promotion of theirs off (the
 * database does it, and audits each).
 */
import { data } from "react-router";

import {
  CloseTo,
  ConfirmModal,
  useCloseTo,
} from "~/components/console/route-modal";
import { getAdvertiser } from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { promoAction } from "~/lib/promos/action.server";

import type { Route } from "./+types/promos-advertiser-confirm";

const HOME = "/console/promos/advertisers";
const VERBS = {
  archive: {
    intent: "archive-advertiser",
    title: "Archive this advertiser?",
    body: "Every promotion of theirs goes off at once. You can restore them later.",
    confirm: "Archive",
  },
  restore: {
    intent: "restore-advertiser",
    title: "Restore this advertiser?",
    body: "Their promotions stay off until you switch each on.",
    confirm: "Restore",
  },
} as const;

export function meta() {
  return [
    { title: "Advertiser | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const advertiser = await getAdvertiser(supabase, params.advertiserId);
  return data(
    {
      advertiser: advertiser
        ? { id: advertiser.id, name: advertiser.name }
        : null,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

export default function AdvertiserConfirm({
  loaderData,
  params,
}: Route.ComponentProps) {
  const closeTo = useCloseTo(HOME);
  if ("gated" in loaderData) return null;
  const verb = VERBS[params.verb as keyof typeof VERBS];
  const advertiser = loaderData.advertiser;
  if (!verb || !advertiser) return <CloseTo to={closeTo} />;
  return (
    <ConfirmModal
      here={`${HOME}/${advertiser.id}/${params.verb}`}
      closeTo={closeTo}
      label={advertiser.name}
      title={verb.title}
      body={verb.body}
      confirm={verb.confirm}
      fields={{ intent: verb.intent, advertiserId: advertiser.id }}
    />
  );
}
