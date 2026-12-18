/**
 * `/console/live/settings`: the su's live settings, a modal over Live
 * classes (owner, 2026-12-18; su only, the database checks again). The
 * default live percentage and the range staff may set, the ceiling of the
 * deal and live together, the share of the live money spent on hours (asked
 * as a percentage, kept as 0..1), what a learner-hour costs, the largest
 * class, the fewest hours a week, the first month's weeks and how long
 * recordings stay. New live deals take the percentages; the hours follow at
 * once.
 */
import { InputField } from "@workspace/ui/components/ui/forms/server";
import { useRouteLoaderData } from "react-router";

import { ModalForm } from "~/components/console/route-modal";
import { NothingHere } from "~/components/school/signed-out";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import {
  LIVE_PERCENT_HARD_MAX,
  LIVE_PERCENT_HARD_MIN,
  LiveSettingsSchema,
  TOTAL_PERCENT_HARD_MAX,
} from "~/schemas/live";

import type { Route } from "./+types/live-settings";
import type { loader as liveLoader } from "./live";

const HERE = "/console/live/settings";
const CLOSE_TO = "/console/live";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

const NUMBER = { type: "number", inputMode: "numeric" } as const;
const DECIMAL = { type: "number", inputMode: "decimal" } as const;

export default function LiveSettingsModal() {
  const page = useRouteLoaderData<typeof liveLoader>("routes/console/live");
  const loaded = page && "su" in page ? page : null;
  if (loaded && !loaded.su) {
    return (
      <NothingHere
        title="Su only"
        body="Only a DriveRush su changes the live settings."
      />
    );
  }
  return <SettingsForm settings={loaded?.settings ?? null} />;
}

function SettingsForm({
  settings: s,
}: {
  settings: {
    live_percent_default: number;
    live_percent_min: number;
    live_percent_max: number;
    total_percent_max: number;
    spend_share: number;
    learner_hour_kes: number;
    max_learners: number;
    min_weekly_class_hours: number;
    first_month_weeks: number;
    recording_days: number;
  } | null;
}) {
  const form = useServerForm({
    schema: LiveSettingsSchema,
    key: "set-live-settings",
    action: HERE,
    defaultValues: {
      intent: "set-live-settings" as const,
      livePercentDefault: s?.live_percent_default ?? 10,
      livePercentMin: s?.live_percent_min ?? 1,
      livePercentMax: s?.live_percent_max ?? 20,
      totalPercentMax: s?.total_percent_max ?? 60,
      // Kept as 0..1, asked as a percentage.
      spendShare: Math.round(Number(s?.spend_share ?? 0.5) * 1000) / 10,
      learnerHourKes: Number(s?.learner_hour_kes ?? 1.5),
      maxLearners: s?.max_learners ?? 200,
      minWeeklyClassHours: Number(s?.min_weekly_class_hours ?? 1),
      firstMonthWeeks: s?.first_month_weeks ?? 4,
      recordingDays: s?.recording_days ?? 30,
    },
  });
  return (
    <ModalForm
      form={form}
      here={HERE}
      closeTo={CLOSE_TO}
      label="Live classes"
      title="Live settings"
      description="New live deals take the percentages; deals already made keep theirs. The hours follow at once, this week included."
      submit="Save the settings"
      size="lg"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <InputField
          name="livePercentDefault"
          label="Default live %"
          description="What the owner's switch sets."
          disabled={form.busy}
          inputProps={{
            ...NUMBER,
            min: LIVE_PERCENT_HARD_MIN,
            max: LIVE_PERCENT_HARD_MAX,
            autoFocus: true,
          }}
        />
        <InputField
          name="livePercentMin"
          label="Lowest staff may set (%)"
          disabled={form.busy}
          inputProps={{
            ...NUMBER,
            min: LIVE_PERCENT_HARD_MIN,
            max: LIVE_PERCENT_HARD_MAX,
          }}
        />
        <InputField
          name="livePercentMax"
          label="Highest staff may set (%)"
          disabled={form.busy}
          inputProps={{
            ...NUMBER,
            min: LIVE_PERCENT_HARD_MIN,
            max: LIVE_PERCENT_HARD_MAX,
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="totalPercentMax"
          label="Ceiling: deal and live (%)"
          description={`20% to ${TOTAL_PERCENT_HARD_MAX}%.`}
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 20, max: TOTAL_PERCENT_HARD_MAX }}
        />
        <InputField
          name="spendShare"
          label="Live money spent on hours (%)"
          description="5% to 100%."
          disabled={form.busy}
          inputProps={{ ...DECIMAL, min: 5, max: 100, step: 0.1 }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <InputField
          name="learnerHourKes"
          label="A learner-hour costs (KES)"
          disabled={form.busy}
          inputProps={{ ...DECIMAL, min: 0.01, max: 100, step: 0.01 }}
        />
        <InputField
          name="maxLearners"
          label="Largest class"
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 2, max: 500 }}
        />
        <InputField
          name="minWeeklyClassHours"
          label="Fewest hours a week"
          disabled={form.busy}
          inputProps={{ ...DECIMAL, min: 0, max: 10, step: 0.5 }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="firstMonthWeeks"
          label="First month (weeks)"
          description="Every running pass counts; DriveRush pays. 0 for none."
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 0, max: 12 }}
        />
        <InputField
          name="recordingDays"
          label="Recordings kept (days)"
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 1, max: 365 }}
        />
      </div>
    </ModalForm>
  );
}
