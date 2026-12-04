/**
 * `/school/:schoolId/agreement.pdf`: the school's deal with DriveRush as a
 * PDF (owner, 2026-12-03), the same document the owner was emailed. The
 * deal in force, or `?deal=<id>` for another of the school's deals. Only
 * the school's owner and admins and DriveRush staff can read its deals
 * (row level security), so anyone else gets 404.
 */
import { data } from "react-router";

import {
  getDealTerms,
  getSchoolDeal,
  listSchoolDeals,
} from "~/database/billing/deals";
import { getSchoolPassInfo } from "~/database/billing/school";
import { getSchool } from "~/database/schools/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { agreementPdf } from "~/lib/payments/agreement";
import { agreementFileName, currentDeal } from "~/lib/payments/deal";
import { appOrigin } from "~/lib/server/app-origin.server";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/agreement-pdf";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) throw data(null, { status: 401, headers });
  const asked = IdSchema.safeParse(url.searchParams.get("deal"));
  const [school, deal, terms, info] = await Promise.all([
    getSchool(supabase, params.schoolId),
    asked.success
      ? getSchoolDeal(supabase, asked.data)
      : listSchoolDeals(supabase, params.schoolId).then(currentDeal),
    getDealTerms(supabase),
    getSchoolPassInfo(supabase, params.schoolId).catch(() => null),
  ]);
  if (!school || !deal || deal.school_id !== school.id) {
    throw data(null, { status: 404, headers });
  }
  const pdf = agreementPdf({
    school: school.name,
    deal,
    minSchoolShareKes: terms.minSchoolShareKes,
    priceKes: info?.price_kes ?? null,
    pageUrl: `${appOrigin(request)}/school/${school.id}/agreement`,
  });
  headers.set("Content-Type", "application/pdf");
  headers.set(
    "Content-Disposition",
    `attachment; filename="${agreementFileName(school.slug, deal.starts_on)}"`,
  );
  headers.set("Cache-Control", "private, no-store");
  return new Response(pdf, { headers });
}
