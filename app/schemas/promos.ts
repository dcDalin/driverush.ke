/**
 * Promotions (owner, 2026-12-03): the shape `active_promos()` hands everyone,
 * and the console's forms and inline actions for exclusive liveries, ads
 * and their advertisers. The database checks everything again (staff only,
 * the 5-livery cap, media paths in the promotion's own folder).
 */
import { z } from "zod";

import { DaySchema, IdSchema, OptionalDaySchema, SlugSchema } from "./fields";

export const PROMO_KINDS = ["livery", "ad"] as const;
export type PromoKind = (typeof PROMO_KINDS)[number];

export const PROMO_SLOTS = [
  "billboard",
  "shop_board",
  "roof_board",
  "board_room_banner",
  "lesson_card",
] as const;
export type PromoSlot = (typeof PROMO_SLOTS)[number];

/**
 * The vehicles besides the saloon a livery promotion may wrap (owner,
 * 2026-12-04, for Faras): `BOARD_CARS` without the saloon, whose wrap is
 * `wrap` and the one a livery needs (a test keeps the two lists in step).
 */
export const PROMO_WRAP_CARS = [
  "hatchback",
  "wagon",
  "crossover",
  "suv",
  "pickup",
  "van",
  "lorry",
] as const;
export type PromoWrapCar = (typeof PROMO_WRAP_CARS)[number];

/** The media key of a vehicle's wrap: `wrap` for the saloon, else `wrap_<car>`. */
export type PromoWrapKind = "wrap" | `wrap_${PromoWrapCar}`;
export const PROMO_WRAP_KINDS = [
  "wrap",
  "wrap_hatchback",
  "wrap_wagon",
  "wrap_crossover",
  "wrap_suv",
  "wrap_pickup",
  "wrap_van",
  "wrap_lorry",
] as const satisfies readonly PromoWrapKind[];

export function isWrapKind(kind: string): kind is PromoWrapKind {
  return (PROMO_WRAP_KINDS as readonly string[]).includes(kind);
}

/** The pictures a promotion can carry, one upload each. */
export const PROMO_MEDIA_KINDS = [
  ...PROMO_WRAP_KINDS,
  "top_board",
  "billboard",
  "shop_board",
  "logo",
  "banner",
] as const;
export type PromoMediaKind = (typeof PROMO_MEDIA_KINDS)[number];

// ── What active_promos() returns ─────────────────────────────────────────

/** A bucket-qualified path: `promo-media/...` or `school-media/...`. */
const QualifiedPath = z
  .string()
  .regex(
    /^(promo-media|school-media)\/[0-9a-f-]{36}\/[a-z_]+\/[0-9a-f]{16}\.(webp|png|jpg)$/,
  );
const Hex = z.string().regex(/^#[0-9a-f]{6}$/);
const QualifiedRef = z.object({
  path: QualifiedPath,
  width: z.number().positive(),
  height: z.number().positive(),
});

const Wrap = z.object({ hi: QualifiedPath, lo: QualifiedPath });

export const ActivePromoSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  kind: z.enum(PROMO_KINDS),
  title: z.string(),
  colours: z.object({ paint: Hex, ink: Hex }),
  weight: z.number().int().min(1).max(10),
  media: z.object({
    wrap: Wrap.optional(),
    ...(Object.fromEntries(
      PROMO_WRAP_CARS.map((car) => [`wrap_${car}`, Wrap.optional()]),
    ) as Record<`wrap_${PromoWrapCar}`, z.ZodOptional<typeof Wrap>>),
    top_board: QualifiedRef.extend({
      metres: z.object({ width: z.number(), height: z.number() }),
      cut: z.number(),
      edge: Hex,
    }).optional(),
    billboard: QualifiedRef.optional(),
    shop_board: QualifiedRef.optional(),
    logo: QualifiedRef.optional(),
    banner: QualifiedRef.optional(),
  }),
  placements: z.array(z.enum(PROMO_SLOTS)),
  school: z.object({ slug: z.string(), name: z.string() }).nullable(),
});
export type ActivePromo = z.infer<typeof ActivePromoSchema>;

/** Every valid row; a row that fails the check is left out (and reported). */
export function parseActivePromos(value: unknown): ActivePromo[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    const parsed = ActivePromoSchema.safeParse(row);
    if (parsed.success) return [parsed.data];
    console.warn(
      "active_promos: a promotion was left out",
      parsed.error.issues,
    );
    return [];
  });
}

// ── The console's lists (all in the address) ─────────────────────────────

const pick = <T extends string>(values: readonly T[], fallback: T) =>
  z
    .string()
    .optional()
    .transform((v) =>
      (values as readonly string[]).includes(v ?? "") ? (v as T) : fallback,
    );

/** `/console/promos?q=&kind=&status=&advertiser=&page=`: a bad value falls back. */
export const PromoFiltersSchema = z.object({
  q: z.string().trim().max(80).catch("").default(""),
  kind: pick(["all", ...PROMO_KINDS] as const, "all"),
  status: pick(["all", "live", "on", "off", "archived"] as const, "all"),
  advertiser: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});
export type PromoFilters = z.infer<typeof PromoFiltersSchema>;

/** `/console/promos/advertisers?q=&show=&page=`. */
export const AdvertiserFiltersSchema = z.object({
  q: z.string().trim().max(80).catch("").default(""),
  show: pick(["current", "archived", "all"] as const, "current"),
  page: z.coerce.number().int().min(1).catch(1).default(1),
});
export type AdvertiserFilters = z.infer<typeof AdvertiserFiltersSchema>;

// ── Forms ────────────────────────────────────────────────────────────────

const OptionalText = (max: number) =>
  z.string().trim().max(max, `At most ${max} characters.`).default("");

/** A new advertiser, or an edit (with `advertiserId`). */
export const SaveAdvertiserSchema = z
  .object({
    intent: z.literal("save-advertiser"),
    advertiserId: z.union([z.literal(""), IdSchema]).default(""),
    name: z
      .string()
      .trim()
      .min(2, "At least 2 characters.")
      .max(120, "At most 120 characters."),
    kind: z.enum(["school", "company"]),
    schoolId: z.union([z.literal(""), IdSchema]).default(""),
    contactName: OptionalText(120),
    contactEmail: z
      .string()
      .trim()
      .toLowerCase()
      .default("")
      .refine((v) => v === "" || z.email().safeParse(v).success, {
        message: "Type a full email address, or leave it empty.",
      }),
    notes: OptionalText(2000),
  })
  .refine((v) => v.kind !== "school" || v.schoolId !== "", {
    path: ["schoolId"],
    message: "Pick the school.",
  });
export type SaveAdvertiserSchemaTypes = z.infer<typeof SaveAdvertiserSchema>;

const Colour = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^#[0-9a-f]{6}$/, "A colour like #1f6f43.");

/**
 * A new promotion, or an edit (with `promoId`). Dates are Kenyan calendar
 * days: it shows from the first day's start to the last day's end. An ad's
 * places come as the slots ticked.
 */
export const SavePromoSchema = z
  .object({
    intent: z.literal("save-promo"),
    promoId: z.union([z.literal(""), IdSchema]).default(""),
    advertiserId: IdSchema,
    kind: z.enum(PROMO_KINDS),
    slug: SlugSchema,
    title: z
      .string()
      .trim()
      .min(2, "At least 2 characters.")
      .max(80, "At most 80 characters."),
    paint: Colour,
    ink: Colour,
    startsOn: DaySchema,
    endsOn: OptionalDaySchema,
    weight: z.coerce
      .number()
      .int("A whole number.")
      .min(1, "From 1 to 10.")
      .max(10, "From 1 to 10."),
    paidUntil: OptionalDaySchema,
    amountKes: z
      .union([z.literal(""), z.coerce.number().int("Whole shillings.").min(0)])
      .default(""),
    useSchoolLivery: z.boolean().default(false),
    placements: z.array(z.enum(PROMO_SLOTS)).default([]),
  })
  .refine((v) => !v.endsOn || v.endsOn >= v.startsOn, {
    path: ["endsOn"],
    message: "The last day is before the first.",
  })
  .refine((v) => !v.useSchoolLivery || v.kind === "livery", {
    path: ["useSchoolLivery"],
    message: "Only a livery can wear the school's.",
  });
export type SavePromoSchemaTypes = z.infer<typeof SavePromoSchema>;

/** The one-tap switch on a promotion's row. */
export const SetPromoActiveSchema = z.object({
  intent: z.literal("set-promo-active"),
  promoId: IdSchema,
  active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

/** Archive or restore a promotion; delete one never switched on. */
export const PromoLifecycleSchema = z.object({
  intent: z.enum(["archive-promo", "restore-promo", "delete-promo"]),
  promoId: IdSchema,
});

/** Archive or restore an advertiser (archiving switches its promotions off). */
export const AdvertiserLifecycleSchema = z.object({
  intent: z.enum(["archive-advertiser", "restore-advertiser"]),
  advertiserId: IdSchema,
});

/** Pictures: PNG, JPEG or WebP, at most 5 MB (the bucket's limit). */
export const PROMO_MEDIA_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;
export const PROMO_MEDIA_MAX_BYTES = 5 * 1024 * 1024;

/**
 * One picture for one slot. The roof board also says its size in metres,
 * how much of each corner is cut and its edge colour (`TopBoard`).
 */
export const UploadPromoMediaSchema = z.object({
  intent: z.literal("upload-promo-media"),
  promoId: IdSchema,
  kind: z.enum(PROMO_MEDIA_KINDS),
  file: z
    .instanceof(File, { message: "Choose a picture." })
    .refine((f) => f.size > 0, { message: "Choose a picture." })
    .refine((f) => f.size <= PROMO_MEDIA_MAX_BYTES, {
      message: "At most 5 MB.",
    })
    .refine((f) => (PROMO_MEDIA_TYPES as readonly string[]).includes(f.type), {
      message: "A PNG, JPEG or WebP picture.",
    }),
  boardWidth: z.coerce.number().min(0.2).max(3).default(1.35),
  boardHeight: z.coerce.number().min(0.1).max(1.5).default(0.45),
  boardCut: z.coerce.number().min(0).max(0.5).default(0.04),
  boardEdge: Colour.default("#e3271b"),
});
export type UploadPromoMediaSchemaTypes = z.infer<
  typeof UploadPromoMediaSchema
>;

/** Takes one picture off a promotion. */
export const RemovePromoMediaSchema = z.object({
  intent: z.literal("remove-promo-media"),
  promoId: IdSchema,
  kind: z.enum(PROMO_MEDIA_KINDS),
});
