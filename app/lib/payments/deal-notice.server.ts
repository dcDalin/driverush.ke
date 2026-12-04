/**
 * Sends a school's deal to its owner (owner, 2026-12-03): the DealNotice
 * email with the agreement PDF attached, through the shared sender, then
 * marks the deal's notice sent. Called by the console as staff, after a
 * change is saved (a new school with its owner's email, a hand-over, a new
 * deal); never throws, like every email: the deal is saved either way and
 * the owner also finds it on the dashboard.
 */
import {
  getDealTerms,
  getSchoolDeal,
  listSchoolDeals,
  markDealNotified,
} from "~/database/billing/deals";
import { getSchoolPassInfo } from "~/database/billing/school";
import { getSchool } from "~/database/schools/queries";
import type { TypedSupabaseClient } from "~/database/types";
import { tellDeal } from "~/lib/email/notify.server";

import { agreementPdf, toBase64 } from "./agreement";
import { agreementFileName } from "./deal";

export async function sendDealNotice(
  supabase: TypedSupabaseClient,
  input: {
    schoolId: string;
    to: string;
    origin: string;
    /** The deal to send; the school's newest when left out. */
    dealId?: string;
    /** The first deal (a new school, a hand-over) or a change. */
    first: boolean;
  },
): Promise<boolean> {
  try {
    const [school, deal, terms, info] = await Promise.all([
      getSchool(supabase, input.schoolId),
      input.dealId
        ? getSchoolDeal(supabase, input.dealId)
        : listSchoolDeals(supabase, input.schoolId).then(
            (all) =>
              // The newest set, whatever its start: what was just agreed.
              [...all].sort((a, b) =>
                b.created_at.localeCompare(a.created_at),
              )[0] ?? null,
          ),
      getDealTerms(supabase),
      getSchoolPassInfo(supabase, input.schoolId).catch(() => null),
    ]);
    if (!school || !deal) return false;
    const pageUrl = `${input.origin}/school/${school.id}/agreement`;
    const priceKes = info?.price_kes ?? null;
    const pdf = agreementPdf({
      school: school.name,
      deal,
      minSchoolShareKes: terms.minSchoolShareKes,
      priceKes,
      pageUrl,
    });
    const sent = await tellDeal(
      input.to,
      {
        school: school.name,
        shareKes: deal.driverush_share_kes,
        minSchoolShareKes: terms.minSchoolShareKes,
        startsOn: deal.starts_on,
        endsOn: deal.ends_on,
        note: deal.note,
        first: input.first,
        priceKes,
        schoolId: school.id,
        origin: input.origin,
      },
      {
        filename: agreementFileName(school.slug, deal.starts_on),
        contentBase64: toBase64(pdf),
        contentType: "application/pdf",
      },
    );
    if (sent.sent) await markDealNotified(supabase, deal.id);
    return sent.sent;
  } catch (error) {
    console.error(
      "[deal] notice not sent:",
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
