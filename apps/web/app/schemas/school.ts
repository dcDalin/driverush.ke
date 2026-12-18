/**
 * A school dashboard's forms and inline actions. Each inline action carries
 * its `intent`, so one route action can tell them apart.
 */
import { z } from "zod";

import {
  BranchIdsSchema,
  EmailSchema,
  IdSchema,
  NameSchema,
  OptionalTextSchema,
} from "./fields";

export const AddStudentSchema = z.object({
  intent: z.literal("add-student"),
  email: EmailSchema,
  branchId: IdSchema,
});
export type AddStudentSchemaTypes = z.infer<typeof AddStudentSchema>;

/** How many emails one "Add many" may hold (the database says the same). */
export const ADD_MANY_MAX = 200;

/** Emails pasted or from a CSV: one per line, or split by commas or spaces. */
export function emailsFrom(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((e) =>
          e
            .trim()
            .replace(/^["'<(]+|["'>)]+$/g, "")
            .toLowerCase(),
        )
        .filter((e) => e.includes("@")),
    ),
  ];
}

export const AddStudentsSchema = z.object({
  intent: z.literal("add-students"),
  branchId: IdSchema,
  emails: z
    .string()
    .trim()
    .min(1, "Paste at least one email.")
    .refine((v) => emailsFrom(v).length > 0, {
      message: "We found no email addresses in that.",
    })
    .refine((v) => emailsFrom(v).length <= ADD_MANY_MAX, {
      message: `At most ${ADD_MANY_MAX} at a time.`,
    }),
});
export type AddStudentsSchemaTypes = z.infer<typeof AddStudentsSchema>;

/** An admin leaving the school they are on (no fields). */
export const LeaveSchoolSchema = z.object({
  intent: z.literal("leave-school"),
});

export const AddAdminSchema = z.object({
  intent: z.literal("add-admin"),
  email: EmailSchema,
  branchIds: BranchIdsSchema,
});
export type AddAdminSchemaTypes = z.infer<typeof AddAdminSchema>;

export const AddBranchSchema = z.object({
  intent: z.literal("add-branch"),
  name: NameSchema,
  town: OptionalTextSchema,
});
export type AddBranchSchemaTypes = z.infer<typeof AddBranchSchema>;

export const UpdateBranchSchema = z.object({
  intent: z.literal("update-branch"),
  branchId: IdSchema,
  name: NameSchema,
  town: OptionalTextSchema,
  isActive: z.boolean(),
});
export type UpdateBranchSchemaTypes = z.infer<typeof UpdateBranchSchema>;

export const SetAdminBranchesSchema = z.object({
  intent: z.literal("set-admin-branches"),
  memberId: IdSchema,
  branchIds: BranchIdsSchema,
});
export type SetAdminBranchesSchemaTypes = z.infer<
  typeof SetAdminBranchesSchema
>;

/** Inline actions posted by keyed fetchers (no form fields to show). */
export const StudentActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("release-student"), linkId: IdSchema }),
  z.object({ intent: z.literal("cancel-student"), linkId: IdSchema }),
  z.object({ intent: z.literal("resend-student"), linkId: IdSchema }),
  // A self-joined learner taken on as the school's own (owner, 2026-12-05).
  z.object({ intent: z.literal("enrol-student"), linkId: IdSchema }),
  z.object({
    intent: z.literal("move-student"),
    linkId: IdSchema,
    branchId: IdSchema,
  }),
]);

export const MemberActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("remove-admin"), memberId: IdSchema }),
  z.object({ intent: z.literal("cancel-invite"), inviteId: IdSchema }),
  z.object({ intent: z.literal("resend-invite"), inviteId: IdSchema }),
]);

const optional = (max: number, message = `At most ${max} characters.`) =>
  z.string().trim().max(max, message).default("");

const PhoneSchema = z
  .string()
  .trim()
  .default("")
  .refine((v) => v === "" || /^\+?[0-9 ]{7,20}$/.test(v), {
    message: "Digits and spaces, like 0712 345 678.",
  });

const HttpsSchema = z
  .string()
  .trim()
  .default("")
  .refine((v) => v === "" || /^https:\/\/[^\s/?#]+\.[^\s]+$/.test(v), {
    message: "A full link starting https://",
  });

const ColourSchema = z
  .string()
  .trim()
  .toLowerCase()
  .default("")
  .refine((v) => v === "" || /^#[0-9a-f]{6}$/.test(v), {
    message: "A colour like #f4a20c.",
  });

const TimeSchema = z
  .string()
  .default("")
  .refine((v) => v === "" || /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v), {
    message: "A time like 08:00.",
  });

/** The school's profile: what learners read about it. Logos upload apart. */
export const UpdateProfileSchema = z.object({
  intent: z.literal("update-profile"),
  tagline: optional(80),
  about: optional(1200),
  phone: PhoneSchema,
  whatsapp: PhoneSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .default("")
    .refine((v) => v === "" || z.email().safeParse(v).success, {
      message: "Type a full email address, like name@gmail.com.",
    }),
  websiteUrl: HttpsSchema,
  facebook: HttpsSchema,
  instagram: HttpsSchema,
  tiktok: HttpsSchema,
  x: HttpsSchema,
  youtube: HttpsSchema,
  brandPaint: ColourSchema,
  brandInk: ColourSchema,
});
export type UpdateProfileSchemaTypes = z.infer<typeof UpdateProfileSchema>;

const opensBeforeCloses = (open: string, close: string) =>
  (open === "" && close === "") ||
  (open !== "" && close !== "" && open < close);

/**
 * A branch's details. Hours as learners need them: weekdays, Saturday and
 * Sunday, each open and close (both empty: closed).
 */
export const UpdateBranchDetailsSchema = z
  .object({
    intent: z.literal("update-branch-details"),
    branchId: IdSchema,
    address: optional(200),
    lat: z
      .string()
      .trim()
      .default("")
      .refine((v) => v === "" || (Number(v) >= -5 && Number(v) <= 5.5), {
        message: "A latitude in Kenya, like -1.2841.",
      }),
    lng: z
      .string()
      .trim()
      .default("")
      .refine((v) => v === "" || (Number(v) >= 33.5 && Number(v) <= 42.5), {
        message: "A longitude in Kenya, like 36.8233.",
      }),
    phone: PhoneSchema,
    weekdaysOpen: TimeSchema,
    weekdaysClose: TimeSchema,
    satOpen: TimeSchema,
    satClose: TimeSchema,
    sunOpen: TimeSchema,
    sunClose: TimeSchema,
  })
  .refine((v) => (v.lat === "") === (v.lng === ""), {
    path: ["lng"],
    message: "Give both, or neither.",
  })
  .refine((v) => opensBeforeCloses(v.weekdaysOpen, v.weekdaysClose), {
    path: ["weekdaysClose"],
    message: "Opening before closing, or both empty.",
  })
  .refine((v) => opensBeforeCloses(v.satOpen, v.satClose), {
    path: ["satClose"],
    message: "Opening before closing, or both empty.",
  })
  .refine((v) => opensBeforeCloses(v.sunOpen, v.sunClose), {
    path: ["sunClose"],
    message: "Opening before closing, or both empty.",
  });
export type UpdateBranchDetailsSchemaTypes = z.infer<
  typeof UpdateBranchDetailsSchema
>;

/** The hours a form gives, as `school_branches.hours` stores them. */
export function hoursFromForm(v: UpdateBranchDetailsSchemaTypes) {
  const day = (open: string, close: string) =>
    open && close ? { open, close } : null;
  const weekday = day(v.weekdaysOpen, v.weekdaysClose);
  return {
    mon: weekday,
    tue: weekday,
    wed: weekday,
    thu: weekday,
    fri: weekday,
    sat: day(v.satOpen, v.satClose),
    sun: day(v.sunOpen, v.sunClose),
  };
}

export const LOGO_KINDS = ["logo", "logo_mono"] as const;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;

/** A logo file (the colour one, or the white one for brass plates). */
export const UploadLogoSchema = z.object({
  intent: z.literal("upload-logo"),
  kind: z.enum(LOGO_KINDS),
  file: z
    .instanceof(File, { message: "Choose a picture." })
    .refine((f) => f.size > 0, { message: "Choose a picture." })
    .refine((f) => f.size <= LOGO_MAX_BYTES, {
      message: "At most 5 MB.",
    })
    .refine((f) => (LOGO_TYPES as readonly string[]).includes(f.type), {
      message: "A PNG, JPEG or WebP picture.",
    }),
});

/**
 * The Students page's roster, all in the address
 * (`?q=&show=&sort=&branch=&when=&page=`): a bad value falls back, never
 * errors. `when` is current (the default) or past students
 * (`private.link_is_current`).
 */
export const RosterParamsSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  show: z
    .enum([
      "all",
      "inactive",
      "stuck",
      "ready",
      "ending",
      "ended",
      "self_joined",
      "invited",
    ])
    .catch("all"),
  sort: z.enum(["recent", "readiness", "name", "time"]).catch("recent"),
  branch: z.uuid().nullable().catch(null),
  when: z.enum(["current", "past"]).catch("current"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type RosterParams = z.infer<typeof RosterParamsSchema>;

/** Reads the roster's params from an address's search. */
export function rosterParams(search: URLSearchParams): RosterParams {
  return RosterParamsSchema.parse({
    q: search.get("q") ?? "",
    show: search.get("show") ?? "all",
    sort: search.get("sort") ?? "recent",
    branch: search.get("branch"),
    when: search.get("when") ?? "current",
    page: search.get("page") ?? 1,
  });
}

/**
 * The Activity page's filters, all in the address
 * (`?awhat=&abranch=&awho=&apage=`, prefixed so they sit beside a console
 * page's own): a bad value falls back, never errors.
 */
export const ActivityParamsSchema = z.object({
  what: z
    .string()
    .regex(/^[a-z_]{3,40}$/)
    .nullable()
    .catch(null),
  branch: z.uuid().nullable().catch(null),
  who: z.uuid().nullable().catch(null),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type ActivityParams = z.infer<typeof ActivityParamsSchema>;

export function activityParams(search: URLSearchParams): ActivityParams {
  const what = search.get("awhat");
  return ActivityParamsSchema.parse({
    what: what && what !== "all" ? what : null,
    branch: search.get("abranch"),
    who: search.get("awho"),
    page: search.get("apage") ?? 1,
  });
}

/**
 * The Invites page's filters (owner, 2026-12-01), in the address
 * (`?vstatus=&vkind=&vq=&vpage=`, prefixed so they sit beside a console
 * page's own): a bad value falls back, never errors.
 */
export const InviteParamsSchema = z.object({
  status: z
    .enum(["all", "waiting", "expired", "accepted", "declined", "withdrawn"])
    .catch("all"),
  kind: z.enum(["all", "student", "team"]).catch("all"),
  q: z.string().trim().max(80).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type InviteParams = z.infer<typeof InviteParamsSchema>;

export function inviteParams(search: URLSearchParams): InviteParams {
  return InviteParamsSchema.parse({
    status: search.get("vstatus") ?? "all",
    kind: search.get("vkind") ?? "all",
    q: search.get("vq") ?? "",
    page: search.get("vpage") ?? 1,
  });
}
