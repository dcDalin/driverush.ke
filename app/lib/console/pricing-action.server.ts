/**
 * The console's price changes (owner, 2026-12-06), su only: an own pass's
 * list price, the school pass's terms, price offers, free time and the free
 * passes emailed to testers (owner, 2026-12-18). Each is
 * validated with its zod schema and done by one `~/database` function; the
 * database checks the su again (private.is_su) and records it in DriveRush's
 * audit trail.
 */
import {
  resendFreePass,
  sendFreePass,
  withdrawFreePass,
} from "~/database/billing/free-passes";
import {
  createPriceOffer,
  grantTime,
  setPlanPrice,
  setSchoolPassTerms,
  stopPriceOffer,
} from "~/database/billing/pricing";
import type { Result } from "~/database/result";
import type { SignedIn } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import {
  CreatePriceOfferSchema,
  FreePassIntentSchema,
  GrantTimeSchema,
  SendFreePassSchema,
  SetPlanPriceSchema,
  SetSchoolPassTermsSchema,
  StopPriceOfferSchema,
} from "~/schemas/billing";

export const PRICING_INTENTS = new Set([
  "set-plan-price",
  "set-school-pass-terms",
  "create-price-offer",
  "stop-price-offer",
  "grant-time",
  "send-free-pass",
  "resend-free-pass",
  "withdraw-free-pass",
]);

/** A Kenyan day's first instant ("2026-12-06" is 00:00 in Nairobi). */
export function nairobiStart(day: string): string {
  return new Date(`${day}T00:00:00+03:00`).toISOString();
}

/** The instant after a Kenyan last day (its midnight, Nairobi). */
export function nairobiEndOf(day: string): string {
  return new Date(
    Date.parse(`${day}T00:00:00+03:00`) + 86_400_000,
  ).toISOString();
}

export async function pricingAction(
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
    case "set-plan-price": {
      const { errors, data: v } = await validateForm(
        formData,
        SetPlanPriceSchema,
      );
      if (errors || !v) return invalid(errors);
      return reply(
        await setPlanPrice(supabase, v.code, v.priceKes),
        "Price saved. The next checkout uses it.",
      );
    }
    case "set-school-pass-terms": {
      const { errors, data: v } = await validateForm(
        formData,
        SetSchoolPassTermsSchema,
      );
      if (errors || !v) return invalid(errors);
      return reply(
        await setSchoolPassTerms(supabase, v),
        "School pass terms saved.",
      );
    }
    case "create-price-offer": {
      const { errors, data: v } = await validateForm(
        formData,
        CreatePriceOfferSchema,
      );
      if (errors || !v) return invalid(errors);
      return reply(
        await createPriceOffer(supabase, {
          code: v.code,
          priceKes: v.priceKes,
          label: v.label,
          startsAt: v.startsOn ? nairobiStart(v.startsOn) : null,
          endsAt: v.lastDay ? nairobiEndOf(v.lastDay) : null,
        }),
        "Offer saved.",
      );
    }
    case "stop-price-offer": {
      const parsed = StopPriceOfferSchema.safeParse(formFields(formData));
      if (!parsed.success) return invalid(null);
      return reply(
        await stopPriceOffer(supabase, parsed.data.offerId),
        "Offer stopped. The list price is back.",
      );
    }
    case "grant-time": {
      const { errors, data: v } = await validateForm(formData, GrantTimeSchema);
      if (errors || !v) return invalid(errors);
      return reply(
        await grantTime(supabase, v),
        "Free time given. It follows any pass they have running.",
      );
    }
    case "send-free-pass": {
      const { errors, data: v } = await validateForm(
        formData,
        SendFreePassSchema,
      );
      if (errors || !v) return invalid(errors);
      return reply(
        await sendFreePass(supabase, v),
        `Free pass sent to ${v.email}.`,
      );
    }
    case "resend-free-pass":
    case "withdraw-free-pass": {
      const parsed = FreePassIntentSchema.safeParse(formFields(formData));
      if (!parsed.success) return invalid(null);
      return parsed.data.intent === "resend-free-pass"
        ? reply(
            await resendFreePass(supabase, parsed.data.inviteId),
            "Sent again. It is open for another 7 days.",
          )
        : reply(
            await withdrawFreePass(supabase, parsed.data.inviteId),
            "Free pass withdrawn. Its link no longer works.",
          );
    }
    default:
      return dataWithError({ ok: false as const }, "Reload and try again.", {
        status: 400,
        headers,
      });
  }
}
