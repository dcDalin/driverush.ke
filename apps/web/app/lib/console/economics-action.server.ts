/**
 * Unit economics' changes (owner, 2026-12-10), su only: spend the su types
 * in at any cadence, its categories and the ratio targets. Each is
 * validated with its zod schema and done by one `~/database` function; the
 * database checks the su again (private.is_su) and records the change in
 * DriveRush's audit trail.
 */
import {
  archiveCostCategory,
  deleteCostEntry,
  saveCostCategory,
  saveCostEntry,
  saveEconomicsTarget,
} from "~/database/console/unit-economics";
import type { Result } from "~/database/result";
import type { SignedIn } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import {
  ArchiveCostCategorySchema,
  CostCategorySchema,
  CostEntrySchema,
  DeleteCostEntrySchema,
  EconomicsTargetSchema,
} from "~/schemas/console";

import { SHARE_METRICS } from "./unit-economics";

export const ECONOMICS_INTENTS = new Set([
  "save-cost-entry",
  "delete-cost-entry",
  "save-cost-category",
  "archive-cost-category",
  "save-economics-target",
]);

export async function economicsAction(
  staff: SignedIn,
  formData: FormData,
  intent: string,
) {
  const { supabase, headers } = staff;
  const reply = (result: Result<unknown>, message: string) =>
    result.error
      ? dataWithError({ ok: false as const }, result.error, {
          status: 400,
          headers,
        })
      : dataWithSuccess({ ok: true as const }, message, { headers });
  const invalid = (errors: unknown) =>
    dataWithError(
      { ok: false as const, errors },
      "Check the highlighted fields.",
      { status: 400, headers },
    );

  switch (intent) {
    case "save-cost-entry": {
      const { errors, data: v } = await validateForm(formData, CostEntrySchema);
      if (errors || !v) return invalid(errors);
      return reply(
        await saveCostEntry(supabase, {
          id: v.id || null,
          categoryId: v.categoryId,
          startsOn: v.startsOn,
          endsOn: v.endsOn,
          amountKes: v.amountKes,
          utmCampaign: v.utmCampaign || null,
          note: v.note || null,
        }),
        v.id ? "Spend saved." : "Spend added. The figures count it now.",
      );
    }
    case "delete-cost-entry": {
      const parsed = DeleteCostEntrySchema.safeParse(formFields(formData));
      if (!parsed.success) return invalid(null);
      return reply(
        await deleteCostEntry(supabase, parsed.data.id),
        "Spend removed.",
      );
    }
    case "save-cost-category": {
      const { errors, data: v } = await validateForm(
        formData,
        CostCategorySchema,
      );
      if (errors || !v) return invalid(errors);
      return reply(
        await saveCostCategory(supabase, {
          id: v.id || null,
          name: v.name,
          kind: v.kind,
          segment: v.segment,
          channel: v.channel === "none" ? null : v.channel,
        }),
        v.id ? "Category saved." : "Category added.",
      );
    }
    case "archive-cost-category": {
      const parsed = ArchiveCostCategorySchema.safeParse(formFields(formData));
      if (!parsed.success) return invalid(null);
      return reply(
        await archiveCostCategory(
          supabase,
          parsed.data.id,
          parsed.data.archived,
        ),
        parsed.data.archived
          ? "Category archived. Its spend still counts."
          : "Category back in use.",
      );
    }
    case "save-economics-target": {
      const { errors, data: v } = await validateForm(
        formData,
        EconomicsTargetSchema,
      );
      if (errors || !v) return invalid(errors);
      // Shares are typed as percentages and kept as 0 to 1.
      const k = SHARE_METRICS.has(v.metric) ? 100 : 1;
      return reply(
        await saveEconomicsTarget(supabase, {
          segment: v.segment,
          metric: v.metric,
          target: v.target / k,
          floor: v.floor / k,
          low: v.low === "" ? null : v.low / k,
        }),
        "Target saved.",
      );
    }
    default:
      return dataWithError({ ok: false as const }, "Reload and try again.", {
        status: 400,
        headers,
      });
  }
}
