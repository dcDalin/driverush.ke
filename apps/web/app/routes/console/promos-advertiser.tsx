/**
 * `/console/promos/advertisers/new` and `/console/promos/advertisers/:advertiserId`:
 * a new advertiser, or one to edit, a modal over the list. A school
 * advertiser names its school (one advertiser per school); kind and school
 * stay once made. Archive and restore are links to a confirm.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  InputField,
  SelectField,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";
import { data, Link, useLocation, useRouteLoaderData } from "react-router";

import {
  CloseTo,
  ModalForm,
  useCloseTo,
} from "~/components/console/route-modal";
import { getAdvertiser } from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { promoAction } from "~/lib/promos/action.server";
import { SaveAdvertiserSchema } from "~/schemas/promos";

import type { Route } from "./+types/promos-advertiser";
import type { loader as listLoader } from "./promos-advertisers";

const HOME = "/console/promos/advertisers";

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
  const advertiser = params.advertiserId
    ? await getAdvertiser(supabase, params.advertiserId)
    : null;
  return data({ advertiser, isNew: !params.advertiserId }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

export default function AdvertiserModal({ loaderData }: Route.ComponentProps) {
  const closeTo = useCloseTo(HOME);
  if ("gated" in loaderData) return null;
  if (!loaderData.isNew && !loaderData.advertiser) {
    return <CloseTo to={closeTo} />;
  }
  return (
    <AdvertiserForm
      key={loaderData.advertiser?.id ?? "new"}
      advertiser={loaderData.advertiser}
      closeTo={closeTo}
    />
  );
}

type Advertiser = NonNullable<
  Exclude<Route.ComponentProps["loaderData"], typeof GATED>["advertiser"]
>;

function AdvertiserForm({
  advertiser,
  closeTo,
}: {
  advertiser: Advertiser | null;
  closeTo: string;
}) {
  const { search } = useLocation();
  const list = useRouteLoaderData<typeof listLoader>("console-advertisers");
  const schools = list && !("gated" in list) ? list.schools : [];
  const here = advertiser ? `${HOME}/${advertiser.id}` : `${HOME}/new`;
  const form = useServerForm({
    schema: SaveAdvertiserSchema,
    key: `save-advertiser:${advertiser?.id ?? "new"}`,
    action: here,
    defaultValues: {
      intent: "save-advertiser",
      advertiserId: advertiser?.id ?? "",
      name: advertiser?.name ?? "",
      kind: advertiser?.kind ?? "company",
      schoolId: advertiser?.school_id ?? "",
      contactName: advertiser?.contact_name ?? "",
      contactEmail: advertiser?.contact_email ?? "",
      notes: advertiser?.notes ?? "",
    },
  });
  const kind = form.methods.watch("kind");
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Advertisers"
      title={advertiser ? advertiser.name : "New advertiser"}
      description={
        advertiser
          ? "Its kind and school stay as made."
          : "A driving school pays as itself; anyone else is a company."
      }
      submit={advertiser ? "Save" : "Add advertiser"}
      size="md"
    >
      {advertiser ? null : (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            name="kind"
            label="Kind"
            disabled={form.busy}
            options={[
              { value: "company", label: "Company" },
              { value: "school", label: "Driving school" },
            ]}
          />
          {kind === "school" ? (
            <SelectField
              name="schoolId"
              label="School"
              placeholder="Pick one"
              disabled={form.busy}
              options={schools.map((s) => ({ value: s.id, label: s.name }))}
            />
          ) : null}
        </div>
      )}
      <InputField
        name="name"
        label="Name"
        disabled={form.busy}
        inputProps={{ placeholder: "Savanna Tyres" }}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="contactName"
          label="Contact (optional)"
          disabled={form.busy}
        />
        <InputField
          name="contactEmail"
          label="Contact email (optional)"
          disabled={form.busy}
          inputProps={{ type: "email", inputMode: "email" }}
        />
      </div>
      <TextareaField
        name="notes"
        label="Notes (optional)"
        description="The deal, who to call. Staff only."
        disabled={form.busy}
      />
      {advertiser ? (
        <Button asChild variant="quiet" className="self-start px-0">
          <Link
            to={`${HOME}/${advertiser.id}/${advertiser.archived_at ? "restore" : "archive"}${search}`}
            preventScrollReset
          >
            {advertiser.archived_at
              ? "Restore this advertiser"
              : "Archive this advertiser"}
          </Link>
        </Button>
      ) : null}
    </ModalForm>
  );
}
