/**
 * The console's schools: search, filters and pages, all in the address
 * (`?q=&status=&livery=&sponsoring=&page=`), so a filtered page can be shared
 * and reloaded, and the database does the searching (`admin_list_schools`).
 * Each row opens the school's own page.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import type * as React from "react";
import { Link, useLocation, useNavigation } from "react-router";

import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { SearchInput } from "~/components/list/search-input";
import type { ConsoleSchoolRow } from "~/database/console/queries";

import { STATUS_BADGE, STATUS_LABEL } from "./school-status";

const STATUS_OPTIONS = [
  { value: "all", label: "Any status" },
  { value: "setup", label: "Setting up" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "archived", label: "Archived" },
] as const;
const LIVERY_OPTIONS = [
  { value: "all", label: "Any livery" },
  { value: "live", label: "Livery live" },
  { value: "draft", label: "Draft only" },
  { value: "none", label: "No livery" },
] as const;
const SPONSORING_OPTIONS = [
  { value: "all", label: "Sponsoring or not" },
  { value: "yes", label: "Sponsoring now" },
  { value: "no", label: "Not sponsoring" },
] as const;

/**
 * Search box and filters; the count (`summary`, which a streaming page fills
 * in when it knows) and "Clear filters" under them.
 */
export function SchoolFilters({ summary }: { summary: React.ReactNode }) {
  return (
    <FilterBar
      params={["q", "status", "livery", "sponsoring"]}
      search={
        <SearchInput
          label="Search schools"
          placeholder="Search by name, short name or owner's email"
        />
      }
      summary={summary}
    >
      <FilterSelect param="status" label="Status" options={STATUS_OPTIONS} />
      <FilterSelect param="livery" label="Livery" options={LIVERY_OPTIONS} />
      <FilterSelect
        param="sponsoring"
        label="Sponsoring"
        options={SPONSORING_OPTIONS}
      />
    </FilterBar>
  );
}

function ownerLine(school: ConsoleSchoolRow) {
  if (school.owner_email) return `Owner ${school.owner_email}`;
  if (school.invited_owner_email)
    return `Invited ${school.invited_owner_email}`;
  return "No owner yet";
}

function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function SchoolList({ schools }: { schools: ConsoleSchoolRow[] }) {
  const navigation = useNavigation();
  // The school page keeps the list's filters for its "All schools" link.
  const { pathname, search } = useLocation();
  const keep = pathname.startsWith("/console/schools") ? search : "";
  const loading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/console/schools";
  if (schools.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
        No school matches. Clear the filters, or create one.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" aria-busy={loading}>
      <ItemGroup
        className={
          loading
            ? "overflow-hidden rounded-3xl border border-line bg-surface opacity-60 shadow-[0_3px_0_0_var(--color-paper-lip)] transition-opacity"
            : "overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]"
        }
      >
        {schools.map((school, i) => (
          <Item
            key={school.id}
            asChild
            className={
              i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
            }
          >
            <Link to={`/console/schools/${school.id}${keep}`}>
              <ItemContent>
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {school.name}
                  <Badge variant={STATUS_BADGE[school.status]}>
                    {STATUS_LABEL[school.status]}
                  </Badge>
                  {school.livery === "live" ? (
                    <Badge variant="outline">livery live</Badge>
                  ) : school.livery === "draft" ? (
                    <Badge variant="outline">draft livery</Badge>
                  ) : null}
                  {school.sponsoring ? (
                    <Badge variant="blue">sponsoring</Badge>
                  ) : null}
                </ItemTitle>
                {/* Each part wraps whole on a phone, never mid-phrase. */}
                <ItemDescription className="flex flex-wrap gap-x-1">
                  {[
                    `/${school.slug}`,
                    ownerLine(school),
                    count(school.branches, "branch", "branches"),
                    count(school.admins, "admin"),
                    `${count(school.students, "student")} this month`,
                  ].map((part, i) => (
                    <span key={i} className="max-w-full truncate">
                      {i > 0 ? "· " : ""}
                      {part}
                    </span>
                  ))}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Icon
                  icon={ChevronRightIcon}
                  size={18}
                  className="text-ink-3"
                />
              </ItemActions>
            </Link>
          </Item>
        ))}
      </ItemGroup>
    </div>
  );
}
