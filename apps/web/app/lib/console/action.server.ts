/**
 * The DriveRush console's changes, shared by `/console` (the school list)
 * and `/console/schools/:schoolId` (one school): each route opens with its
 * own staff gate (`requireStaff`), then hands the form here. Every intent is
 * validated with its zod schema and done by one `~/database` function, and
 * the database checks the caller again (private.is_staff, private.is_su,
 * row level security).
 */
import { isSuRole } from "~/database/auth/roles";
import { setSchoolDeal } from "~/database/billing/deals";
import {
  decideSchoolBank,
  setSchoolBank,
  syncSchoolSplit,
} from "~/database/billing/paystack-changes";
import { allowBankChange, setSchoolPayments } from "~/database/billing/school";
import * as consoleDb from "~/database/console/mutations";
import {
  findAccountIdByEmail,
  getConsoleSchool,
} from "~/database/console/queries";
import { runPaystackCheck } from "~/database/ledger/paystack-check";
import {
  adminSetSchoolLive,
  getSchoolLiveStatus,
  setLiveSettings,
} from "~/database/live/deal";
import type { Result } from "~/database/result";
import type { SignedIn } from "~/lib/auth/require.server";
import {
  ECONOMICS_INTENTS,
  economicsAction,
} from "~/lib/console/economics-action.server";
import {
  PRICING_INTENTS,
  pricingAction,
} from "~/lib/console/pricing-action.server";
import { formFields, readFormIntent } from "~/lib/forms/form-intent";
import {
  dataWithError,
  dataWithSuccess,
  redirectWithSuccess,
} from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import { ledgerAction } from "~/lib/ledger/action.server";
import { liveBlockSaid } from "~/lib/live/status-words";
import { notSentProperly } from "~/lib/school/action.server";
import {
  AllowBankChangeSchema,
  ReviewBankSchema,
  SetDealSchema,
  SetPassCodeSchema,
  SetUpPaymentsSchema,
} from "~/schemas/billing";
import {
  ConsoleActionSchema,
  CreateSchoolSchema,
  GrantRoleSchema,
  HandOverSchema,
  SaveLiveryDraftSchema,
  SetSponsorshipSchema,
} from "~/schemas/console";
import {
  AdminLiveOffSchema,
  AdminLiveOnSchema,
  type AdminLiveOnSchemaTypes,
  LiveSettingsSchema,
} from "~/schemas/live";

export async function consoleAction(staff: SignedIn, formData: FormData) {
  const { supabase, headers } = staff;
  const intent = readFormIntent(formData);
  if (!intent) return notSentProperly(headers);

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
  const noAccount = () =>
    dataWithError(
      { ok: false as const },
      "No account has that email. They sign up first.",
      { status: 400, headers },
    );

  if (intent === "create-school") {
    const { errors, data: v } = await validateForm(
      formData,
      CreateSchoolSchema,
    );
    if (errors || !v) return invalid(errors);
    const result = await consoleDb.createSchool(supabase, {
      name: v.name,
      slug: v.slug,
      ownerEmail: v.ownerEmail,
      percent: v.percent,
      months: v.months,
    });
    if (result.error) {
      return dataWithError({ ok: false as const }, result.error, {
        status: 400,
        headers,
      });
    }
    // With an owner's email, the database queued their invite and their
    // deal with the agreement attached (admin_create_school).
    // Straight to the new school, to set it up or check it.
    return redirectWithSuccess(
      `/console/schools/${result.data}`,
      v.ownerEmail
        ? "School created. Its owner is invited."
        : "School created. Set it up, then hand it over.",
      { headers },
    );
  }

  if (intent === "hand-over") {
    const { errors, data: v } = await validateForm(formData, HandOverSchema);
    if (errors || !v) return invalid(errors);
    // The database queues the emails in the same change: the admins staff
    // added while setting it up, the owner's invite (with what is done and
    // left) and the school's deal with its agreement
    // (admin_hand_over_school).
    const result = await consoleDb.handOverSchool(
      supabase,
      v.schoolId,
      v.email,
      v.keepPrevious,
    );
    return reply(
      result,
      result.data === "invited"
        ? "Handed over: they own it once they sign up with that email."
        : "Handed over: they own it now.",
    );
  }

  if (intent === "save-livery-draft") {
    const { errors, data: v } = await validateForm(
      formData,
      SaveLiveryDraftSchema,
    );
    if (errors || !v) {
      return dataWithError(
        { ok: false as const },
        "The upload did not finish. Try again.",
        { status: 400, headers },
      );
    }
    const saved = await consoleDb.createLiveryDraft(supabase, v.draft);
    if (saved.error) return reply(saved, "");
    return dataWithSuccess(
      { ok: true as const },
      "Livery saved as a draft. Preview it, then publish.",
      { headers },
    );
  }

  if (intent === "set-sponsorship") {
    const { errors, data: v } = await validateForm(
      formData,
      SetSponsorshipSchema,
    );
    if (errors || !v) return invalid(errors);
    return reply(
      await consoleDb.setSponsorship(supabase, v),
      "Sponsorship saved.",
    );
  }

  if (intent === "set-up-payments") {
    // A bank DriveRush sets itself skips the owner's request and a second
    // look: su only, checked before Paystack makes anything (the database
    // refuses too).
    if (!isSuRole(staff.caller.role)) {
      return dataWithError(
        { ok: false as const },
        "Only DriveRush su can set a school's bank directly. Review the owner's request instead.",
        { status: 403, headers },
      );
    }
    const { errors, data: v } = await validateForm(
      formData,
      SetUpPaymentsSchema,
    );
    if (errors || !v) return invalid(errors);
    return reply(
      await setSchoolBank(supabase, {
        schoolId: v.schoolId,
        code: v.code,
        bankCode: v.bankCode,
        accountNumber: v.accountNumber,
        accountName: v.accountName,
      }),
      "Bank live. The school's learners can pay through it now.",
    );
  }

  if (intent === "set-pass-code") {
    const { errors, data: v } = await validateForm(formData, SetPassCodeSchema);
    if (errors || !v) return invalid(errors);
    return reply(
      await setSchoolPayments(supabase, {
        schoolId: v.schoolId,
        code: v.code,
        subaccountCode: null,
        bankLabel: null,
        accountName: null,
      }),
      "Code saved. Links with the old code stop working.",
    );
  }

  if (intent === "set-deal") {
    const { errors, data: v } = await validateForm(formData, SetDealSchema);
    if (errors || !v) return invalid(errors);
    const before = await getConsoleSchool(supabase, v.schoolId);
    const result = await setSchoolDeal(supabase, {
      schoolId: v.schoolId,
      percent: v.percent,
      startsOn: v.startsOn || undefined,
      months: v.months,
      note: v.note || null,
    });
    if (result.error) return reply(result, "");
    // The owner gets the new deal with its agreement, queued by the
    // database (admin_set_school_deal). A school still being set up gets
    // its newest deal at the hand-over instead.
    const to = before?.ownerEmail ?? before?.invitedOwnerEmail ?? null;
    const told =
      to && before?.school.status !== "setup"
        ? "Deal saved. The owner is emailed the agreement."
        : "Deal saved. The owner gets it when the school is handed over.";
    // The split on the school's Paystack subaccount follows the deal in
    // force (owner, 2026-12-11): set now for a deal that starts today, by
    // the daily job for a later one. The deal stands if Paystack fails.
    const split = await syncSchoolSplit(supabase, v.schoolId);
    if (split.error) {
      return dataWithError(
        { ok: true as const },
        `${told} Paystack still has the old split: ${split.error} Send it again from Payments.`,
        { headers },
      );
    }
    return reply(result, told);
  }

  // An early bank change (owner, 2026-12-19): a live bank otherwise stays
  // 30 days and 3 are sent in 30 days. Any staff; the owner is told.
  if (intent === "allow-bank-change") {
    const { errors, data: v } = await validateForm(
      formData,
      AllowBankChangeSchema,
    );
    if (errors || !v) return invalid(errors);
    return reply(
      await allowBankChange(supabase, { schoolId: v.schoolId, note: v.note }),
      "Early bank change allowed. The owner has been told.",
    );
  }

  // Live classes (owner, 2026-12-18; docs/live/economics.md): staff switch
  // them on at a percentage in the su's range, change it, or switch them
  // off. Each is a new deal from today; the owner is emailed the agreement
  // (switching on waits for their yes) and Paystack's split follows.
  if (intent === "set-school-live" || intent === "school-live-off") {
    const on = intent === "set-school-live";
    let v: AdminLiveOnSchemaTypes | { schoolId: string };
    if (on) {
      const parsed = await validateForm(formData, AdminLiveOnSchema);
      if (parsed.errors || !parsed.data) return invalid(parsed.errors);
      v = parsed.data;
    } else {
      // A yes from a ConfirmModal: a keyed fetcher's fields, no honeypot.
      const parsed = AdminLiveOffSchema.safeParse(formFields(formData));
      if (!parsed.success) return notSentProperly(headers);
      v = parsed.data;
    }
    const livePercent = "livePercent" in v ? v.livePercent : null;
    const status = await getSchoolLiveStatus(supabase, v.schoolId);
    const refuse = (message: string) =>
      dataWithError({ ok: false as const }, message, { status: 400, headers });
    if (on && status) {
      // Said in staff's words before the database says it in the owner's.
      const min = status.live_percent_min;
      const max = status.live_percent_max;
      if (livePercent != null && (livePercent < min || livePercent > max)) {
        return refuse(`Live classes take ${min}% to ${max}% of each pass.`);
      }
      const blocked =
        status.blocked === "live_over_ceiling" ? null : status.blocked;
      const over =
        livePercent != null &&
        status.deal_percent + livePercent > status.total_percent_max;
      const why = liveBlockSaid(
        blocked ?? (over ? "live_over_ceiling" : null),
        "staff",
        {
          dealPercent: status.deal_percent,
          livePercent,
          totalPercentMax: status.total_percent_max,
        },
      );
      if (why) return refuse(why);
    }
    const result = await adminSetSchoolLive(supabase, {
      schoolId: v.schoolId,
      livePercent,
      note: "note" in v ? v.note : undefined,
    });
    if (result.error) return reply(result, "");
    const was = status?.live_percent ?? null;
    const told = !on
      ? "Live classes off. The owner is emailed the new agreement."
      : was == null
        ? "Live classes switched on. They start once the owner accepts the new agreement, emailed to them."
        : "Live percentage changed. The owner is emailed the new agreement to accept.";
    // The subaccount's percentage is the deal plus live classes: set it now
    // (the trigger has marked the school; this does not wait for the job).
    const split = await syncSchoolSplit(supabase, v.schoolId);
    if (split.error) {
      return dataWithError(
        { ok: true as const },
        `${told} Paystack still has the old split: ${split.error} Send it again from Payments.`,
        { headers },
      );
    }
    return reply(result, told);
  }

  // The live settings: DriveRush su only (the database checks private.is_su).
  if (intent === "set-live-settings") {
    if (!isSuRole(staff.caller.role)) {
      return dataWithError(
        { ok: false as const },
        "Only a DriveRush su changes the live settings.",
        { status: 403, headers },
      );
    }
    const { errors, data: v } = await validateForm(
      formData,
      LiveSettingsSchema,
    );
    if (errors || !v) return invalid(errors);
    const result = await setLiveSettings(supabase, {
      livePercentDefault: v.livePercentDefault,
      livePercentMin: v.livePercentMin,
      livePercentMax: v.livePercentMax,
      totalPercentMax: v.totalPercentMax,
      // The form asks a percentage; the database keeps a share (0..1).
      spendShare: Math.round(v.spendShare * 100) / 10000,
      learnerHourKes: v.learnerHourKes,
      maxLearners: v.maxLearners,
      minWeeklyClassHours: v.minWeeklyClassHours,
      firstMonthWeeks: v.firstMonthWeeks,
      recordingDays: v.recordingDays,
    });
    return reply(
      result,
      "Live settings saved. This week's hours follow at once; deals keep their percentages.",
    );
  }

  if (intent === "review-bank") {
    const { errors, data: v } = await validateForm(formData, ReviewBankSchema);
    if (errors || !v) return invalid(errors);
    const approve = v.decision === "approve";
    // The owner hears the decision by email, queued by the database
    // (admin_review_bank).
    const result = await decideSchoolBank(supabase, {
      schoolId: v.schoolId,
      approve,
      note: v.note || null,
    });
    return reply(
      result,
      approve
        ? "Bank approved. The school takes payments now."
        : "Bank turned down. The owner sees why.",
    );
  }

  // The ledger: DriveRush su only (the database checks private.is_su too).
  if (
    [
      "post-adjustment",
      "record-older-payout",
      "reverse-entry",
      "close-period",
      "reopen-period",
      "refund-payment",
    ].includes(intent)
  ) {
    if (!isSuRole(staff.caller.role)) {
      return dataWithError(
        { ok: false as const },
        "Only DriveRush su changes the books or refunds a payment.",
        { status: 403, headers },
      );
    }
    return ledgerAction(staff, formData, intent);
  }

  // Prices, offers and free time: DriveRush su only (owner, 2026-12-06; the
  // database checks private.is_su too).
  if (PRICING_INTENTS.has(intent)) {
    if (!isSuRole(staff.caller.role)) {
      return dataWithError(
        { ok: false as const },
        "Only a DriveRush su changes prices or gives free time and free passes.",
        { status: 403, headers },
      );
    }
    return pricingAction(staff, formData, intent);
  }

  // Unit economics' spend, categories and targets: su only (owner,
  // 2026-12-10; the database checks private.is_su too).
  if (ECONOMICS_INTENTS.has(intent)) {
    if (!isSuRole(staff.caller.role)) {
      return dataWithError(
        { ok: false as const },
        "Only a DriveRush su changes spend or targets.",
        { status: 403, headers },
      );
    }
    return economicsAction(staff, formData, intent);
  }

  if (intent === "grant-role") {
    const { errors, data: v } = await validateForm(formData, GrantRoleSchema);
    if (errors || !v) return invalid(errors);
    const userId = await findAccountIdByEmail(supabase, v.email);
    if (!userId) return noAccount();
    return reply(
      await consoleDb.grantPlatformRole(supabase, userId, v.role),
      "Role granted.",
    );
  }

  // Inline actions from keyed fetchers.
  const fields = formFields(formData);
  if (!fields || fields.intent !== intent) return notSentProperly(headers);
  const parsed = ConsoleActionSchema.safeParse(fields);
  if (!parsed.success) {
    return dataWithError(
      { ok: false as const },
      "Something is missing. Reload and try again.",
      { status: 400, headers },
    );
  }
  const v = parsed.data;
  switch (v.intent) {
    case "set-status":
      return reply(
        await consoleDb.setSchoolStatus(supabase, v.schoolId, v.status),
        "Status saved.",
      );
    case "publish-livery":
      return reply(
        await consoleDb.publishLivery(supabase, v.liveryId),
        "Livery published. Phones see it within a few minutes.",
      );
    case "retire-livery":
      return reply(
        await consoleDb.retireLivery(supabase, v.liveryId),
        "Livery taken off the board.",
      );
    case "delete-livery":
      return reply(
        await consoleDb.deleteLivery(supabase, v.liveryId),
        "Livery deleted.",
      );
    case "end-sponsorship":
      return reply(
        await consoleDb.endSponsorship(supabase, v.sponsorshipId),
        "Sponsorship ended today.",
      );
    case "sync-split":
      return reply(
        await syncSchoolSplit(supabase, v.schoolId),
        "Paystack is in step with the school.",
      );
    case "check-paystack":
      return reply(
        await runPaystackCheck(supabase),
        "Checking with Paystack. The result shows here in a minute.",
      );
    case "revoke-role": {
      const userId = await findAccountIdByEmail(supabase, v.email);
      if (!userId) return noAccount();
      return reply(
        await consoleDb.revokePlatformRole(supabase, userId, v.role),
        "Role revoked.",
      );
    }
  }
}
