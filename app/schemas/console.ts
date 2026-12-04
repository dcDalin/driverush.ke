/** The DriveRush console's forms and inline actions. */
import { z } from "zod";

import { DealMonthsSchema, DealShareSchema } from "./billing";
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
 * deal comes with it: DriveRush's share (KES 50 to 800) and its term.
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
  /** Its first deal (owner, 2026-12-03): what DriveRush keeps of each pass. */
  shareKes: DealShareSchema.default(300),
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

/** A sponsorship: its cars take turns for guests and free learners. */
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
  stills: z.record(z.string(), MediaPath),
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
  // The board pictures photographed in the console (`board-stills.ts`):
  // school-media paths, which the table's check holds to the school.
  z.object({
    intent: z.literal("save-livery-stills"),
    liveryId: IdSchema,
    poster: MediaPath,
    poster_2400: MediaPath,
    og: MediaPath,
  }),
  z.object({ intent: z.literal("end-sponsorship"), sponsorshipId: IdSchema }),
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
