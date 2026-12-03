/**
 * The console's promotion changes, shared by every `/console/promos*` route:
 * each route opens with its own staff gate (`requireStaff`), then hands the
 * form here. Every intent is validated with its zod schema and done by one
 * `~/database/promos` function; the database checks the caller again (row
 * level security: private.is_staff) and holds the rules (the 5-livery cap,
 * pictures before going live, never deleting one that has been on).
 */
import {
  removePromoMedia,
  uploadPromoMedia,
} from "~/database/promos/media.server";
import * as promos from "~/database/promos/mutations";
import { getPromo } from "~/database/promos/queries";
import type { Result } from "~/database/result";
import type { SignedIn } from "~/lib/auth/require.server";
import { formFields, readFormIntent } from "~/lib/forms/form-intent";
import { checkHoneypot } from "~/lib/forms/honeypot.server";
import {
  dataWithError,
  dataWithSuccess,
  redirectWithSuccess,
} from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import { notSentProperly } from "~/lib/school/action.server";
import {
  AdvertiserLifecycleSchema,
  PROMO_MEDIA_MAX_BYTES,
  PromoLifecycleSchema,
  RemovePromoMediaSchema,
  SaveAdvertiserSchema,
  SavePromoSchema,
  SetPromoActiveSchema,
  UploadPromoMediaSchema,
} from "~/schemas/promos";

import { forgetActivePromos } from "./catalog.server";

/** One picture and its form fields. */
const MAX_BODY_BYTES = PROMO_MEDIA_MAX_BYTES + 512 * 1024;

const DONE = {
  "save-advertiser": "Advertiser saved.",
  "archive-advertiser": "Advertiser archived. Its promotions are switched off.",
  "restore-advertiser": "Advertiser restored.",
  "save-promo": "Promotion saved.",
  "archive-promo": "Archived. It is off and kept in the records.",
  "restore-promo": "Restored. It stays off until you switch it on.",
  "delete-promo": "Deleted.",
  "upload-promo-media": "Picture saved.",
  "remove-promo-media": "Picture removed.",
} as const;

export async function promoAction(
  { supabase, headers }: SignedIn,
  request: Request,
) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return dataWithError({ ok: false as const }, "At most 5 MB.", {
      status: 413,
      headers,
    });
  }
  const formData = await request.formData();
  const intent = readFormIntent(formData);
  if (!intent) return notSentProperly(headers);

  const reply = (result: Result<unknown>, message: string) => {
    if (result.error) {
      return dataWithError({ ok: false as const }, result.error, {
        status: 400,
        headers,
      });
    }
    // This server's copy of what is shown now is stale: read it again.
    forgetActivePromos();
    return dataWithSuccess({ ok: true as const }, message, { headers });
  };
  const invalid = (errors: unknown) =>
    dataWithError(
      { ok: false as const, errors },
      "Check the highlighted fields.",
      { status: 400, headers },
    );
  const missing = () =>
    dataWithError(
      { ok: false as const },
      "Something is missing. Reload and try again.",
      { status: 400, headers },
    );

  switch (intent) {
    case "save-advertiser": {
      const { errors, data: v } = await validateForm(
        formData,
        SaveAdvertiserSchema,
      );
      if (errors || !v) return invalid(errors);
      return reply(await promos.saveAdvertiser(supabase, v), DONE[intent]);
    }

    case "save-promo": {
      const { errors, data: v } = await validateForm(formData, SavePromoSchema);
      if (errors || !v) return invalid(errors);
      const result = await promos.savePromo(supabase, v);
      if (result.error || v.promoId) return reply(result, DONE[intent]);
      forgetActivePromos();
      // A new one: straight to its page, to add its pictures.
      return redirectWithSuccess(
        `/console/promos/${result.data}`,
        "Saved, switched off. Add its pictures, then switch it on.",
        { headers },
      );
    }

    case "upload-promo-media": {
      // A file, so a plain multipart form: the honeypot, then the same
      // checks the browser made.
      await checkHoneypot(formData);
      const parsed = UploadPromoMediaSchema.safeParse({
        intent,
        promoId: formData.get("promoId"),
        kind: formData.get("kind"),
        file: formData.get("file"),
        boardWidth: formData.get("boardWidth") ?? undefined,
        boardHeight: formData.get("boardHeight") ?? undefined,
        boardCut: formData.get("boardCut") ?? undefined,
        boardEdge: formData.get("boardEdge") ?? undefined,
      });
      if (!parsed.success) {
        return dataWithError(
          { ok: false as const },
          parsed.error.issues[0]?.message ?? "Choose a picture.",
          { status: 400, headers },
        );
      }
      const v = parsed.data;
      const promo = await getPromo(supabase, v.promoId);
      if (!promo) return missing();
      return reply(
        await uploadPromoMedia({
          supabase,
          promoId: v.promoId,
          kind: v.kind,
          file: v.file,
          board: {
            width: v.boardWidth,
            height: v.boardHeight,
            cut: v.boardCut,
            edge: v.boardEdge,
          },
          previous: (promo.media ?? {}) as Record<string, unknown>,
        }),
        DONE[intent],
      );
    }
  }

  // Inline actions and confirms: plain fields from keyed fetchers.
  const fields = formFields(formData);
  if (!fields || fields.intent !== intent) return notSentProperly(headers);

  switch (intent) {
    case "set-promo-active": {
      const parsed = SetPromoActiveSchema.safeParse(fields);
      if (!parsed.success) return missing();
      const { promoId, active } = parsed.data;
      return reply(
        await promos.setPromoActive(supabase, promoId, active),
        active ? "Switched on." : "Switched off.",
      );
    }
    case "archive-promo":
    case "restore-promo":
    case "delete-promo": {
      const parsed = PromoLifecycleSchema.safeParse(fields);
      if (!parsed.success) return missing();
      const { promoId } = parsed.data;
      const result =
        intent === "delete-promo"
          ? await promos.deletePromo(supabase, promoId)
          : await promos.setPromoArchived(
              supabase,
              promoId,
              intent === "archive-promo",
            );
      return reply(result, DONE[intent]);
    }
    case "archive-advertiser":
    case "restore-advertiser": {
      const parsed = AdvertiserLifecycleSchema.safeParse(fields);
      if (!parsed.success) return missing();
      return reply(
        await promos.setAdvertiserArchived(
          supabase,
          parsed.data.advertiserId,
          intent === "archive-advertiser",
        ),
        DONE[intent],
      );
    }
    case "remove-promo-media": {
      const parsed = RemovePromoMediaSchema.safeParse(fields);
      if (!parsed.success) return missing();
      const promo = await getPromo(supabase, parsed.data.promoId);
      if (!promo) return missing();
      return reply(
        await removePromoMedia({
          supabase,
          promoId: parsed.data.promoId,
          kind: parsed.data.kind,
          previous: (promo.media ?? {}) as Record<string, unknown>,
        }),
        DONE[intent],
      );
    }
  }
  return notSentProperly(headers);
}
