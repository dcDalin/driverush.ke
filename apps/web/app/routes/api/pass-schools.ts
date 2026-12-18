/**
 * `/api/pass-schools?q=`: the schools a learner can join on /pass, found by
 * name or code as they type (owner, 2026-12-05), for the school search's
 * fetcher (`SchoolPicker`). With nothing typed, the first of them by name,
 * so the dropdown opens with schools to pick. Signed in only; only schools that take payments,
 * at most 8, each with its logo, towns and code. No price: the pass card
 * shows it, self-enrolment fee included, once they pick one.
 */
import type {
  SearchableItem,
  SearchAnswer,
} from "@workspace/ui/components/ui/async-searchable-dropdown";
import { data } from "react-router";

import { searchPassSchools } from "~/database/billing/checkout";
import { getSupabaseServerEnv } from "~/database/env.server";
import { requireUser } from "~/lib/auth/require.server";
import { mediaUrl } from "~/lib/board/school-catalog";
import { PRIVATE_NO_STORE } from "~/lib/http-cache";
import { PassSchoolQuerySchema } from "~/schemas/billing";

import type { Route } from "./+types/pass-schools";

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await requireUser(request);
  headers.set("Cache-Control", PRIVATE_NO_STORE);
  const { q } = PassSchoolQuerySchema.parse(
    Object.fromEntries(url.searchParams),
  );
  const base = getSupabaseServerEnv().SUPABASE_URL;
  const schools = await searchPassSchools(supabase, q);
  const items: SearchableItem[] = schools.map((school) => ({
    value: school.code,
    label: school.school_name,
    description: [school.towns.join(", "), school.code]
      .filter(Boolean)
      .join(" · "),
    imageUrl: school.logo ? mediaUrl(base, school.logo) : null,
  }));
  return data<SearchAnswer>({ q, items }, { headers });
}
