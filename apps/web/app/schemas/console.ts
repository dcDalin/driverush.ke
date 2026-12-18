/** The DriveRush console's forms and inline actions. */
import { z } from "zod";

import {
  DEAL_PERCENT_DEFAULT,
  DealMonthsSchema,
  DealPercentSchema,
} from "./billing";
import {
  DaySchema,
  EmailSchema,
  IdSchema,
  NameSchema,
  OptionalDaySchema,
  SlugSchema,
} from "./fields";

/**
 * A new school. Leave the owner's email empty to set the school up first
 * (hidden until it is handed over); with one, it is live at once. Its first
 * deal comes with it: DriveRush's percentage of each pass (10% to 50%) and
 * its term.
 */
export const CreateSchoolSchema = z.object({
  intent: z.literal("create-school"),
  name: NameSchema,
  slug: SlugSchema,
  ownerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .default("")
    .refine((v) => v === "" || z.email().safeParse(v).success, {
      message:
        "Type a full email address, or leave it empty to set it up first.",
    }),
  /** Its first deal (owner, 2026-12-06): the percentage DriveRush keeps. */
  percent: DealPercentSchema.default(DEAL_PERCENT_DEFAULT),
  months: DealMonthsSchema.default(6),
});
export type CreateSchoolSchemaTypes = z.infer<typeof CreateSchoolSchema>;

/** Hands a school to its owner (and puts a school in setup live). */
export const HandOverSchema = z.object({
  intent: z.literal("hand-over"),
  schoolId: IdSchema,
  email: EmailSchema,
  /** Changing the owner: the old one stays on as an admin of every branch. */
  keepPrevious: z.boolean().default(false),
});
export type HandOverSchemaTypes = z.infer<typeof HandOverSchema>;

export const GrantRoleSchema = z.object({
  intent: z.literal("grant-role"),
  email: EmailSchema,
  role: z.enum(["driverush_admin", "driverush_su"]),
});
export type GrantRoleSchemaTypes = z.infer<typeof GrantRoleSchema>;

/** A sponsorship: the site names the school among the board's schools. */
export const SetSponsorshipSchema = z
  .object({
    intent: z.literal("set-sponsorship"),
    schoolId: IdSchema,
    startsOn: DaySchema,
    endsOn: OptionalDaySchema,
    note: z.string().trim().max(200, "At most 200 characters.").default(""),
  })
  .refine((v) => !v.endsOn || v.endsOn >= v.startsOn, {
    path: ["endsOn"],
    message: "The end is before the start.",
  });
export type SetSponsorshipSchemaTypes = z.infer<typeof SetSponsorshipSchema>;

const MediaPath = z
  .string()
  .regex(/^[0-9a-f-]{36}\/livery\/[0-9a-f]{16}\.(webp|png|jpg)$/);
const Hex = z.string().regex(/^#[0-9a-f]{6}$/);
const HiLo = z.object({ hi: MediaPath, lo: MediaPath });

/**
 * A draft livery whose files the browser has just uploaded. The database
 * checks it again (each path in the school's own folder, staff only).
 */
export const LiveryDraftRowSchema = z.object({
  school_id: IdSchema,
  label: z.string().trim().min(1).max(80),
  base_color: Hex,
  rail: z.object({ gold: Hex, red: Hex }),
  paint: z.record(z.string(), HiLo).refine((p) => Object.keys(p).length > 0),
  // Null for a livery whose cars wear no roof board.
  top_board: z
    .object({
      path: MediaPath,
      width: z.number().positive(),
      height: z.number().positive(),
      metres: z.object({ width: z.number(), height: z.number() }),
      cut: z.number(),
      edge: Hex,
    })
    .nullable(),
  banner: HiLo,
  posters: z.object({ logo: MediaPath, lessons: MediaPath }),
  marks: z.object({ full: MediaPath, mono: MediaPath }),
  thumbs: z.record(z.string(), MediaPath),
});
export type LiveryDraftRow = z.infer<typeof LiveryDraftRowSchema>;

/** The draft row, posted as JSON (remix-hook-form encoding) once its files are stored. */
export const SaveLiveryDraftSchema = z.object({
  intent: z.literal("save-livery-draft"),
  draft: LiveryDraftRowSchema,
});

/** The console's school list, from the address (?q=&status=&livery=&sponsoring=&page=). */
export const SchoolFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  status: z
    .enum(["any", "setup", "active", "suspended", "archived"])
    .catch("any"),
  livery: z.enum(["any", "live", "draft", "none"]).catch("any"),
  sponsoring: z.enum(["any", "yes", "no"]).catch("any"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

/**
 * `/console/liveries`: every school's cars, searched by school, live or
 * draft (or retired), one vehicle across schools or all of each school's.
 */
export const LiveryFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  status: z.enum(["any", "live", "draft", "retired"]).catch("any"),
  car: z
    .enum([
      "all",
      "saloon",
      "hatchback",
      "wagon",
      "pickup",
      "suv",
      "van",
      "lorry",
      "crossover",
    ])
    .catch("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

/** Inline actions posted by keyed fetchers. */
export const ConsoleActionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("set-status"),
    schoolId: IdSchema,
    status: z.enum(["active", "suspended", "archived"]),
  }),
  z.object({ intent: z.literal("publish-livery"), liveryId: IdSchema }),
  z.object({ intent: z.literal("retire-livery"), liveryId: IdSchema }),
  z.object({ intent: z.literal("delete-livery"), liveryId: IdSchema }),
  z.object({ intent: z.literal("end-sponsorship"), sponsorshipId: IdSchema }),
  /** The school's deal sent to Paystack as its split (after a change). */
  z.object({ intent: z.literal("sync-split"), schoolId: IdSchema }),
  /** Import the payouts and check against Paystack now (Finance overview). */
  z.object({ intent: z.literal("check-paystack") }),
  z.object({
    intent: z.literal("revoke-role"),
    email: EmailSchema,
    role: z.enum(["driverush_admin", "driverush_su"]),
  }),
]);

/** The console's Learners list, all in the address; a bad value falls back. */
export const LearnerFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  school: z.uuid().nullable().catch(null),
  scope: z.enum(["any", "school", "none"]).catch("any"),
  activity: z.enum(["any", "active", "inactive", "never"]).catch("any"),
  paid: z.enum(["any", "yes", "no"]).catch("any"),
  sort: z
    .enum(["recent", "joined", "readiness", "time", "name"])
    .catch("recent"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

/** The Insights period, in days. */
export const InsightsPeriodSchema = z.object({
  period: z.enum(["7", "30", "90"]).catch("30"),
});

// ── Unit economics (su only; owner, 2026-12-10) ─────────────────────────

/** The window presets on Unit economics (`all` is the default, 90 days). */
export const ECONOMICS_PERIODS = ["all", "30", "180", "365", "ever"] as const;

/** Unit economics' filters, all in the address; a bad value falls back. */
export const UnitEconomicsFiltersSchema = z.object({
  period: z.enum(ECONOMICS_PERIODS).catch("all"),
  from: z.union([z.literal(""), DaySchema]).catch(""),
  to: z.union([z.literal(""), DaySchema]).catch(""),
  channel: z
    .enum(["ads_meta", "ads_tiktok", "campaign", "friend", "direct"])
    .nullable()
    .catch(null),
  school: z.uuid().nullable().catch(null),
  pricing: z.enum(["all", "list", "offer"]).catch("all"),
  grace: z.enum(["14", "7", "30"]).catch("14"),
  cap: z.enum(["24", "12", "36"]).catch("24"),
  alloc: z.enum(["accounts", "revenue", "none"]).catch("accounts"),
});
export type UnitEconomicsFilters = z.infer<typeof UnitEconomicsFiltersSchema>;

const WholeKesSchema = z.coerce
  .number({ message: "Type the amount in shillings." })
  .int("Whole shillings.")
  .min(1, "At least KES 1.")
  .max(100_000_000, "At most KES 100,000,000.");

/** Money the su spent (or will) over a range of days: a day, a week, a month or any range. */
export const CostEntrySchema = z
  .object({
    intent: z.literal("save-cost-entry"),
    id: z.union([z.literal(""), IdSchema]).default(""),
    categoryId: IdSchema,
    cadence: z.enum(["day", "week", "month", "custom"]).default("month"),
    startsOn: DaySchema,
    endsOn: DaySchema,
    amountKes: WholeKesSchema,
    utmCampaign: z
      .string()
      .trim()
      .max(80, "At most 80 characters.")
      .default(""),
    note: z.string().trim().max(200, "At most 200 characters.").default(""),
  })
  .refine((v) => v.endsOn >= v.startsOn, {
    path: ["endsOn"],
    message: "The last day is on or after the first.",
  })
  .refine(
    (v) => (Date.parse(v.endsOn) - Date.parse(v.startsOn)) / 86_400_000 <= 366,
    { path: ["endsOn"], message: "At most a year in one entry." },
  );
export type CostEntrySchemaTypes = z.infer<typeof CostEntrySchema>;

export const DeleteCostEntrySchema = z.object({
  intent: z.literal("delete-cost-entry"),
  id: IdSchema,
});

/** A spend category: what it buys (winning accounts or running), and for whom. */
export const CostCategorySchema = z
  .object({
    intent: z.literal("save-cost-category"),
    id: z.union([z.literal(""), IdSchema]).default(""),
    name: z
      .string()
      .trim()
      .min(2, "At least 2 characters.")
      .max(60, "At most 60 characters."),
    kind: z.enum(["acquisition", "running"]),
    segment: z.enum(["learners", "schools", "shared"]),
    channel: z
      .enum(["none", "ads_meta", "ads_tiktok", "campaign", "friend", "direct"])
      .default("none"),
  })
  .refine(
    (v) =>
      v.channel === "none" ||
      (v.kind === "acquisition" && v.segment !== "schools"),
    {
      path: ["channel"],
      message: "Only spend to win learners has a channel.",
    },
  );
export type CostCategorySchemaTypes = z.infer<typeof CostCategorySchema>;

export const ArchiveCostCategorySchema = z.object({
  intent: z.literal("archive-cost-category"),
  id: IdSchema,
  archived: z.enum(["true", "false"]).transform((v) => v === "true"),
});

const RatioSchema = (what: string) =>
  z.coerce
    .number({ message: `Type ${what}.` })
    .min(0, "0 or more.")
    .max(1000, "At most 1,000.");

/** A target for one ratio of one customer category. */
export const EconomicsTargetSchema = z.object({
  intent: z.literal("save-economics-target"),
  segment: z.enum(["learners", "schools"]),
  metric: z.enum([
    "ltv_cac",
    "cac_acv",
    "payback_months",
    "gross_margin",
    "quick_ratio",
    "lost_churn",
    "nrr",
  ]),
  target: RatioSchema("the target"),
  floor: RatioSchema("the floor"),
  low: z.union([z.literal(""), RatioSchema("the low edge")]).default(""),
});
export type EconomicsTargetSchemaTypes = z.infer<typeof EconomicsTargetSchema>;
