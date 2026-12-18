/**
 * `/console/economics/categories/new` and `.../categories/:categoryId`: a
 * spend category made or changed (su only; the database checks again).
 * Closes back to the list of categories.
 */
import {
  InputField,
  SelectField,
} from "@workspace/ui/components/ui/forms/server";
import * as React from "react";
import { data } from "react-router";

import {
  CloseTo,
  ModalForm,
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
import { useServerForm } from "~/lib/forms/use-server-form";
import { CostCategorySchema } from "~/schemas/console";

import type { Route } from "./+types/economics-category";

const LIST = "/console/economics/categories";

export async function loader({
  request,
  params,
  context: router,
}: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok || !gate.su) return data(GATED, { headers });
  const category = params.categoryId
    ? ((await listCostCategories(supabase)).find(
        (c) => c.id === params.categoryId,
      ) ?? null)
    : null;
  return data({ category, isNew: !params.categoryId }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function EconomicsCategory({
  loaderData,
}: Route.ComponentProps) {
  const closeTo = useCloseTo(LIST);
  if ("gated" in loaderData) return null;
  if (!loaderData.isNew && !loaderData.category)
    return <CloseTo to={closeTo} />;
  return (
    <CategoryForm
      key={loaderData.category?.id ?? "new"}
      category={loaderData.category}
      closeTo={closeTo}
    />
  );
}

type Channel = keyof typeof CHANNEL_SAID;

function CategoryForm({
  category,
  closeTo,
}: {
  category: CostCategory | null;
  closeTo: string;
}) {
  const here = category ? `${LIST}/${category.id}` : `${LIST}/new`;
  const form = useServerForm({
    schema: CostCategorySchema,
    key: `save-cost-category:${category?.id ?? "new"}`,
    action: here,
    defaultValues: {
      intent: "save-cost-category" as const,
      id: category?.id ?? "",
      name: category?.name ?? "",
      kind: (category?.kind ?? "acquisition") as "acquisition" | "running",
      segment: (category?.segment ?? "learners") as
        "learners" | "schools" | "shared",
      channel: (category?.channel || "none") as Channel | "none",
    },
  });
  const kind = form.methods.watch("kind");
  const segment = form.methods.watch("segment");
  const channelOk = kind === "acquisition" && segment !== "schools";
  const { setValue } = form.methods;
  // Only spend to win learners has a channel.
  React.useEffect(() => {
    if (!channelOk) setValue("channel", "none");
  }, [channelOk, setValue]);
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Spend categories"
      title={category ? category.name : "New category"}
      description="Winning spend goes into CAC; running spend into gross margin. Shared spend is split between learners and schools by the page's Shared spend filter."
      submit={category ? "Save" : "Add category"}
      size="md"
    >
      <InputField
        name="name"
        label="Name"
        disabled={form.busy}
        inputProps={{ maxLength: 60, placeholder: "Meta ads" }}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          name="kind"
          label="What it buys"
          disabled={form.busy}
          options={[
            { value: "acquisition", label: "Winning accounts (CAC)" },
            { value: "running", label: "Running DriveRush (margin)" },
          ]}
        />
        <SelectField
          name="segment"
          label="For"
          disabled={form.busy}
          options={[
            { value: "learners", label: "Learners (direct)" },
            { value: "schools", label: "Driving schools" },
            { value: "shared", label: "Both (shared)" },
          ]}
        />
      </div>
      {channelOk ? (
        <SelectField
          name="channel"
          label="Channel"
          description="Matches how learners first came, so the channel gets its own CAC."
          disabled={form.busy}
          options={[
            { value: "none", label: "No channel" },
            ...(Object.keys(CHANNEL_SAID) as Channel[]).map((c) => ({
              value: c,
              label: CHANNEL_SAID[c],
            })),
          ]}
        />
      ) : null}
    </ModalForm>
  );
}
