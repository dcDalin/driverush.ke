/**
 * The live deal and the weekly hours (owner, 2026-12-18;
 * docs/live/economics.md). A school opts into live classes and DriveRush
 * keeps its live percentage more of each pass; the database holds every
 * rule (`live/functions/live_deal.sql`). The owner switches it
 * (`setSchoolLive`), staff switch or change it (`adminSetSchoolLive`), both
 * dashboards read where it stands (`getSchoolLiveStatus`), staff list the
 * schools with it (`listLiveSchools`) and the su keeps the settings
 * (`getLiveSettings`, `setLiveSettings`). Reads throw, writes return a
 * `Result`.
 */
import { orThrow, toResult } from "../result";
import type { Database, TypedSupabaseClient } from "../types";

type Fn<N extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][N]["Returns"];

export type SchoolLiveStatus = Fn<"school_live_status">[number];
export type LiveSchool = Fn<"admin_live_schools">[number];
export type LiveSettings = Database["public"]["Tables"]["live_settings"]["Row"];

/** Why live classes cannot be switched on now, as the database says it. */
export type LiveBlock =
  | "school_in_setup"
  | "school_inactive"
  | "payments_not_ready"
  | "deal_not_accepted"
  | "live_over_ceiling";

/** Where a school's live classes stand: on, why not, this week's hours. */
export async function getSchoolLiveStatus(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<SchoolLiveStatus | null> {
  const rows = orThrow(
    await supabase.rpc("school_live_status", { p_school_id: schoolId }),
  );
  return rows[0] ?? null;
}

/** The owner: live classes on (at the su's default) or off. Returns the new deal. */
export async function setSchoolLive(
  supabase: TypedSupabaseClient,
  input: { schoolId: string; on: boolean },
) {
  return toResult(
    await supabase.rpc("school_set_live", {
      p_school_id: input.schoolId,
      p_on: input.on,
    }),
  );
}

/** Staff: live classes on at a percentage, changed, or off (null). */
export async function adminSetSchoolLive(
  supabase: TypedSupabaseClient,
  input: { schoolId: string; livePercent: number | null; note?: string },
) {
  return toResult(
    await supabase.rpc("admin_set_school_live", {
      p_school_id: input.schoolId,
      // A null switches it off; the generated type says number only.
      p_live_percent: input.livePercent as number,
      p_note: input.note || undefined,
    }),
  );
}

/** Staff: every school with a live deal in force, and its hours this week. */
export async function listLiveSchools(
  supabase: TypedSupabaseClient,
): Promise<LiveSchool[]> {
  return orThrow(await supabase.rpc("admin_live_schools"));
}

/** Staff: the su's settings. */
export async function getLiveSettings(
  supabase: TypedSupabaseClient,
): Promise<LiveSettings | null> {
  const rows = orThrow(await supabase.rpc("live_settings_read"));
  return rows[0] ?? null;
}

/** The su changes the settings (the database checks every range again). */
export async function setLiveSettings(
  supabase: TypedSupabaseClient,
  input: {
    livePercentDefault: number;
    livePercentMin: number;
    livePercentMax: number;
    totalPercentMax: number;
    spendShare: number;
    learnerHourKes: number;
    maxLearners: number;
    minWeeklyClassHours: number;
    firstMonthWeeks: number;
    recordingDays: number;
  },
) {
  return toResult(
    await supabase.rpc("admin_set_live_settings", {
      p_live_percent_default: input.livePercentDefault,
      p_live_percent_min: input.livePercentMin,
      p_live_percent_max: input.livePercentMax,
      p_total_percent_max: input.totalPercentMax,
      p_spend_share: input.spendShare,
      p_learner_hour_kes: input.learnerHourKes,
      p_max_learners: input.maxLearners,
      p_min_weekly_class_hours: input.minWeeklyClassHours,
      p_first_month_weeks: input.firstMonthWeeks,
      p_recording_days: input.recordingDays,
    }),
  );
}
