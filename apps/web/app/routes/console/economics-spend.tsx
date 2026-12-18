/**
 * `/console/economics/spend/new` and `/console/economics/spend/:entryId`:
 * "Add spend" and changing one, a modal over Unit economics (su only; the
 * database checks again). Money spent over a run of days at any cadence (a
 * day, a week, a month, or any range up to a year): the cadence fills the
 * last day from the first. The page counts it by day, so a window takes its
 * fair part.
 */
import {
  InputField,
  SelectField,
  TextareaField,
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
  type CostEntry,
  listCostCategories,
  listCostEntries,
} from "~/database/console/unit-economics";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { EVER_FROM } from "~/lib/console/unit-economics";
import { useServerForm } from "~/lib/forms/use-server-form";
import { kenyaToday } from "~/lib/payments/deal";
import { CostEntrySchema } from "~/schemas/console";

import type { Route } from "./+types/economics-spend";

const HOME = "/console/economics";

export function meta() {
  return [
    { title: "Spend | Unit economics | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({
  request,
  params,
  context: router,
}: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok || !gate.su) return data(GATED, { headers });
  const today = kenyaToday();
  const [categories, entries] = await Promise.all([
    listCostCategories(supabase),
    params.entryId
      ? listCostEntries(supabase, EVER_FROM, addDays(today, 366))
      : Promise.resolve([] as CostEntry[]),
  ]);
  const entry = params.entryId
    ? (entries.find((e) => e.id === params.entryId) ?? null)
    : null;
  return data(
    { categories, entry, isNew: !params.entryId, today },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

function addDays(day: string, n: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** The month's last day: the same day next month, less one. */
function monthEnd(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  const next = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()),
  );
  // 31 Jan + 1 month rolls into March: hold it at the next month's end.
  if (next.getUTCMonth() !== (d.getUTCMonth() + 1) % 12) next.setUTCDate(0);
  else next.setUTCDate(next.getUTCDate() - 1);
  return next.toISOString().slice(0, 10);
}

type Cadence = "day" | "week" | "month" | "custom";

function endFor(cadence: Cadence, start: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  if (cadence === "day") return start;
  if (cadence === "week") return addDays(start, 6);
  if (cadence === "month") return monthEnd(start);
  return null;
}

function cadenceOf(e: CostEntry): Cadence {
  if (e.starts_on === e.ends_on) return "day";
  if (addDays(e.starts_on, 6) === e.ends_on) return "week";
  if (monthEnd(e.starts_on) === e.ends_on) return "month";
  return "custom";
}

const SEGMENT_WORD: Record<string, string> = {
  learners: "learners",
  schools: "schools",
  shared: "shared",
};

export default function SpendModal({ loaderData }: Route.ComponentProps) {
  const closeTo = useCloseTo(HOME);
  if ("gated" in loaderData) return null;
  if (!loaderData.isNew && !loaderData.entry) return <CloseTo to={closeTo} />;
  return (
    <SpendForm
      key={loaderData.entry?.id ?? "new"}
      entry={loaderData.entry}
      categories={loaderData.categories}
      today={loaderData.today}
      closeTo={closeTo}
    />
  );
}

function SpendForm({
  entry,
  categories,
  today,
  closeTo,
}: {
  entry: CostEntry | null;
  categories: CostCategory[];
  today: string;
  closeTo: string;
}) {
  const here = entry ? `${HOME}/spend/${entry.id}` : `${HOME}/spend/new`;
  const monthStart = `${today.slice(0, 8)}01`;
  const usable = categories.filter(
    (c) => !c.archived_at || c.id === entry?.category_id,
  );
  const form = useServerForm({
    schema: CostEntrySchema,
    key: `save-cost-entry:${entry?.id ?? "new"}`,
    action: here,
    defaultValues: {
      intent: "save-cost-entry" as const,
      id: entry?.id ?? "",
      categoryId: entry?.category_id ?? usable[0]?.id ?? "",
      cadence: entry ? cadenceOf(entry) : "month",
      startsOn: entry?.starts_on ?? monthStart,
      endsOn: entry?.ends_on ?? monthEnd(monthStart),
      amountKes: entry?.amount_kes ?? ("" as unknown as number),
      utmCampaign: entry?.utm_campaign ?? "",
      note: entry?.note ?? "",
    },
  });
  const { watch, setValue } = form.methods;
  const cadence = watch("cadence") as Cadence;
  const startsOn = watch("startsOn") as string;
  const categoryId = watch("categoryId") as string;
  const category = categories.find((c) => c.id === categoryId);
  React.useEffect(() => {
    const end = endFor(cadence, startsOn);
    if (end) setValue("endsOn", end, { shouldValidate: false });
  }, [cadence, startsOn, setValue]);

  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Unit economics"
      title={entry ? "Change spend" : "Add spend"}
      description="What you spent (or will) over a run of days. Each day takes its share, so any window counts its fair part."
      submit={entry ? "Save" : "Add spend"}
      size="md"
    >
      <SelectField
        name="categoryId"
        label="Category"
        disabled={form.busy}
        description={
          category
            ? `${category.kind === "acquisition" ? "Winning accounts" : "Running DriveRush"}, for ${SEGMENT_WORD[category.segment] ?? category.segment}${category.channel ? `, channel ${category.channel}` : ""}.`
            : "Add one under Categories first."
        }
        options={usable.map((c) => ({ value: c.id, label: c.name }))}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          name="cadence"
          label="Over"
          disabled={form.busy}
          options={[
            { value: "day", label: "A day" },
            { value: "week", label: "A week" },
            { value: "month", label: "A month" },
            { value: "custom", label: "Any days" },
          ]}
        />
        <InputField
          name="startsOn"
          label="First day"
          disabled={form.busy}
          inputProps={{ type: "date" }}
        />
        <InputField
          name="endsOn"
          label="Last day"
          disabled={form.busy}
          // Read only, not disabled: a disabled field is not sent.
          inputProps={{
            type: "date",
            min: startsOn,
            readOnly: cadence !== "custom",
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="amountKes"
          label="Amount (KES)"
          description="For the whole run of days."
          disabled={form.busy}
          inputProps={{ type: "number", inputMode: "numeric", min: 1 }}
        />
        <InputField
          name="utmCampaign"
          label="Campaign (optional)"
          description="The ad's utm_campaign, to match its sign-ups."
          disabled={form.busy}
          inputProps={{ maxLength: 80, placeholder: "december-launch" }}
        />
      </div>
      <TextareaField
        name="note"
        label="Note (optional)"
        disabled={form.busy}
        textareaProps={{ maxLength: 200, rows: 2 }}
      />
    </ModalForm>
  );
}
