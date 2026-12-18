/**
 * `/console/economics/targets`: the ratio targets per customer category, a
 * modal over Unit economics (su only; the database checks again). Each
 * ratio has a target (met: green), a floor (past it: red, bleeding) and,
 * for the ACV rule, a low edge (under it there is room to spend more).
 * Shares are typed as percentages. One ratio is saved at a time.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { InputField } from "@workspace/ui/components/ui/forms/server";
import { ServerFormProvider } from "@workspace/ui/components/ui/forms/server";
import { data } from "react-router";

import {
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
} from "~/components/console/route-modal";
import {
  listEconomicsTargets,
  type Target,
} from "~/database/console/unit-economics";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { SHARE_METRICS, TARGET_LABELS } from "~/lib/console/unit-economics";
import { useServerForm } from "~/lib/forms/use-server-form";
import { EconomicsTargetSchema } from "~/schemas/console";

import type { Route } from "./+types/economics-targets";

const HOME = "/console/economics";
const HERE = `${HOME}/targets`;

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok || !gate.su) return data(GATED, { headers });
  return data({ targets: await listEconomicsTargets(supabase) }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

const asTyped = (metric: string, n: number) =>
  SHARE_METRICS.has(metric) ? Math.round(n * 1000) / 10 : n;

type Metric = (typeof EconomicsTargetSchema.shape.metric.options)[number];

function TargetRow({ t }: { t: Target }) {
  const said = TARGET_LABELS[t.metric];
  const share = SHARE_METRICS.has(t.metric);
  const form = useServerForm({
    schema: EconomicsTargetSchema,
    key: `save-economics-target:${t.segment}:${t.metric}`,
    action: HERE,
    defaultValues: {
      intent: "save-economics-target" as const,
      segment: t.segment,
      metric: t.metric as Metric,
      target: asTyped(t.metric, t.target),
      floor: asTyped(t.metric, t.floor),
      low: t.low === null ? "" : asTyped(t.metric, t.low),
    },
  });
  const { methods, fetcher, formRef, busy } = form;
  const unit = share
    ? " (%)"
    : t.metric === "payback_months"
      ? " (months)"
      : " (×)";
  return (
    <ServerFormProvider methods={methods}>
      <fetcher.Form
        ref={formRef}
        method="post"
        action={HERE}
        onSubmit={methods.handleSubmit}
        noValidate
        className="flex flex-col gap-2 py-4"
      >
        <p className="m-0 text-[14px] font-semibold">
          {said?.label ?? t.metric}{" "}
          <span className="font-normal text-ink-3">
            {t.direction === "higher" ? "higher is better" : "lower is better"}
          </span>
        </p>
        <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <InputField
            name="target"
            label={`Target${unit}`}
            disabled={busy}
            inputProps={{
              type: "number",
              inputMode: "decimal",
              step: "any",
              min: 0,
            }}
          />
          <InputField
            name="floor"
            label={`Floor${unit}`}
            disabled={busy}
            inputProps={{
              type: "number",
              inputMode: "decimal",
              step: "any",
              min: 0,
            }}
          />
          {t.low !== null || t.metric === "cac_acv" ? (
            <InputField
              name="low"
              label={`Low edge${unit}`}
              disabled={busy}
              inputProps={{
                type: "number",
                inputMode: "decimal",
                step: "any",
                min: 0,
              }}
            />
          ) : (
            <span className="hidden sm:block" />
          )}
          <Button type="submit" variant="paper" isLoading={busy}>
            Save
          </Button>
        </div>
      </fetcher.Form>
    </ServerFormProvider>
  );
}

export default function EconomicsTargets({ loaderData }: Route.ComponentProps) {
  const closeTo = useCloseTo(HOME);
  if ("gated" in loaderData) return null;
  const { targets } = loaderData;
  return (
    <RouteModal closeTo={closeTo} label="Unit economics" size="lg">
      <RouteModalHeader
        title="Targets"
        description="Met at the target, bleeding past the floor, amber between. The owner's rules: LTV:CAC 6× (CAC at most a sixth of LTV) and CAC 50% to 75% of ACV."
      />
      <RouteModalBody className="pt-2">
        {(["learners", "schools"] as const).map((segment) => (
          <section key={segment} className="flex flex-col">
            <h3 className="m-0 mt-2 text-[16px] font-semibold">
              {segment === "learners" ? "Learners (direct)" : "Driving schools"}
            </h3>
            <div className="divide-y divide-line">
              {targets
                .filter((t) => t.segment === segment)
                .map((t) => (
                  <TargetRow key={`${t.segment}:${t.metric}`} t={t} />
                ))}
            </div>
          </section>
        ))}
      </RouteModalBody>
      <RouteModalFooter closeTo={closeTo} cancelLabel="Done" />
    </RouteModal>
  );
}
