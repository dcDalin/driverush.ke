/**
 * "Find my school" on /pass (owner, 2026-12-05): a learner searches the
 * schools that take payments by name or code (`/api/pass-schools`, through
 * the dropdown's fetcher) and picks theirs. Picking puts its code in the
 * address (`?code=`), so the page's loader shows that school's pass, its
 * branches and any self-enrolment fee, as a school's shared code link does.
 */
import { href, useSearchParams } from "react-router";

import {
  AsyncSearchableDropdown,
  type SearchableItem,
} from "~/components/ui/async-searchable-dropdown";

export function SchoolPicker({
  selected,
}: {
  /** The school whose code is in the address, if it was found. */
  selected: SearchableItem | null;
}) {
  const [, setSearchParams] = useSearchParams();
  return (
    <AsyncSearchableDropdown
      href={href("/api/pass-schools")}
      fetcherKey="pass-schools"
      label="Your driving school"
      selected={selected}
      size="xl"
      selectPlaceholder="Search your driving school"
      searchPlaceholder="School name or code, like HELTZ"
      hintPlaceholder="Type 2 letters of its name or code."
      notFoundPlaceholder="No school takes payments by that name or code yet."
      onSelect={(school) =>
        setSearchParams(
          (params) => {
            const next = new URLSearchParams(params);
            next.set("code", school.value);
            return next;
          },
          { preventScrollReset: true },
        )
      }
    />
  );
}
