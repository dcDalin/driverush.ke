/**
 * The class's school, as the 3D board wears it: its paint on the class's
 * car and on the cars the instructor puts down in "School" colours, its
 * logo on the table's brass, its classroom round the table. Read once per
 * page from `board_schools()` (the main site's catalog of the same rows).
 *
 * A class names its school. The sample classes name schools that may not
 * exist where they run: they wear the first school with a live livery, so
 * a sample always shows a school's car.
 */
import { type Sponsor, toSponsor } from "@workspace/board-3d/school";
import { createContext, use, useEffect, useState } from "react";

import { getBoardSchools } from "~/database/board-schools";
import { getSupabase } from "~/database/supabase";
import type { ClientEnv } from "~/lib/env";

let schools: Promise<Sponsor[]> | null = null;

function loadSchools(env: ClientEnv): Promise<Sponsor[]> {
  schools ??= getBoardSchools(getSupabase(env))
    .then((rows) => rows.map((row) => toSponsor(row, env.SUPABASE_URL)))
    .catch(() => {
      // No schools (offline, or Supabase down): plain cars, and ask again
      // next time.
      schools = null;
      return [];
    });
  return schools;
}

/** The school a class named, or a stand-in with a livery for a sample. */
export function pickSchool(
  list: readonly Sponsor[],
  name: string,
  sample: boolean,
): Sponsor | null {
  const named = list.find((s) => s.school === name);
  if (named) return named;
  return sample ? (list.find((s) => s.livery) ?? null) : null;
}

export function useSchoolOf(
  env: ClientEnv,
  name: string,
  sample: boolean,
): Sponsor | null {
  const [school, setSchool] = useState<Sponsor | null>(null);
  useEffect(() => {
    let live = true;
    void loadSchools(env).then((list) => {
      if (live) setSchool(pickSchool(list, name, sample));
    });
    return () => {
      live = false;
    };
  }, [env, name, sample]);
  return school;
}

export const SchoolContext = createContext<Sponsor | null>(null);

/** The class's school, inside a class. */
export function useClassSchool(): Sponsor | null {
  return use(SchoolContext);
}
