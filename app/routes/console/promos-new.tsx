/**
 * `/console/promos/new`: a new promotion, a modal over the list. It is made
 * switched off; saving opens its own page to add the pictures, then it can
 * go live.
 */
import { useRouteLoaderData } from "react-router";

import { PromoFields } from "~/components/console/promos";
import { ModalForm, useCloseTo } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { promoAction } from "~/lib/promos/action.server";
import { kenyaDay } from "~/lib/promos/dates";
import { SavePromoSchema } from "~/schemas/promos";

import type { Route } from "./+types/promos-new";
import type { loader as promosLoader } from "./promos";

const HERE = "/console/promos/new";

export function meta() {
  return [
    { title: "New promotion | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/* No loader: the list under it is gated and reads the advertisers. */

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

export default function PromoNew() {
  const closeTo = useCloseTo("/console/promos");
  const list = useRouteLoaderData<typeof promosLoader>("console-promos");
  const advertisers = list && !("gated" in list) ? list.advertisers : [];
  const form = useServerForm({
    schema: SavePromoSchema,
    key: "save-promo:new",
    action: HERE,
    defaultValues: {
      intent: "save-promo",
      promoId: "",
      advertiserId: "",
      kind: "livery",
      slug: "",
      title: "",
      paint: "#1f2937",
      ink: "#111827",
      startsOn: kenyaDay(new Date()),
      endsOn: "",
      weight: 5,
      paidUntil: "",
      amountKes: "",
      useSchoolLivery: false,
      placements: [],
    },
  });
  const kind = form.methods.watch("kind") === "ad" ? "ad" : "livery";
  const advertiserId = form.methods.watch("advertiserId");
  const advertiserKind =
    advertisers.find((a) => a.id === advertiserId)?.kind ?? null;
  return (
    <ModalForm
      form={form}
      here={HERE}
      closeTo={closeTo}
      label="Promotions"
      title="New promotion"
      description="It starts switched off. Add its pictures next, then switch it on."
      submit="Make it"
      size="lg"
    >
      {advertisers.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-3">
          Add an advertiser first (Advertisers tab): every promotion has one.
        </p>
      ) : null}
      <PromoFields
        busy={form.busy}
        kind={kind}
        advertiserKind={advertiserKind}
        advertisers={advertisers}
        isNew
      />
    </ModalForm>
  );
}
