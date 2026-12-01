/**
 * `/account/notifications` (owner, 2026-11-30): every notification of the
 * signed-in person, all schools and their own, newest first, a page at a
 * time (`?before=`), filtered to one school (`?school=`) or the unread.
 * About one person: never cached.
 */
import { data, Link, useLocation } from "react-router";

import { SiteNav } from "~/components/brand/site-nav";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { NeedsSignIn } from "~/components/school/signed-out";
import { Button } from "~/components/ui/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "~/components/ui/item";
import { listMyNotifications } from "~/database/notifications";
import { listMySchools } from "~/database/schools/queries";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient } from "~/lib/auth/require.server";
import { notificationWords } from "~/lib/notifications/kinds";
import { sinceDay } from "~/lib/progress/format";

import type { Route } from "./+types/account-notifications";

export function meta() {
  return [
    { title: "Notifications | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

const PAGE = 30;
const UUID = /^[0-9a-f-]{36}$/i;

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  const school = url.searchParams.get("school");
  const before = url.searchParams.get("before");
  const [items, schools] = await Promise.all([
    listMyNotifications(supabase, {
      schoolId: school && UUID.test(school) ? school : null,
      unreadOnly: url.searchParams.get("show") === "unread",
      before: before && !Number.isNaN(Date.parse(before)) ? before : null,
      limit: PAGE,
    }),
    listMySchools(supabase),
  ]);
  return data(
    {
      signedIn: true as const,
      items,
      schools: schools.map((s) => ({ id: s.id, name: s.name })),
      more: items.length === PAGE ? items.at(-1)!.created_at : null,
    },
    { headers },
  );
}

export default function AccountNotifications({
  loaderData,
}: Route.ComponentProps) {
  const { search } = useLocation();
  const older = (at: string) => {
    const next = new URLSearchParams(search);
    next.set("before", at);
    return `?${next.toString()}`;
  };
  return (
    <>
      <SiteNav />
      <main className="mx-auto min-h-screen w-full max-w-2xl px-5 pb-24 text-ink sm:px-9">
        {!loaderData.signedIn ? (
          <NeedsSignIn
            title="Notifications"
            body="Sign in to see what happened at your schools and on your pass."
          />
        ) : (
          <section className="flex flex-col gap-4 py-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="m-0 font-display text-[28px] font-bold tracking-tight">
                Notifications
              </h1>
              <Button asChild variant="paper" size="sm">
                <Link to="/account/notifications/settings">Settings</Link>
              </Button>
            </div>
            <FilterBar params={["school", "show"]} pageKey="before">
              {loaderData.schools.length > 0 ? (
                <FilterSelect
                  param="school"
                  pageKey="before"
                  label="School"
                  options={[
                    { value: "all", label: "Everything" },
                    ...loaderData.schools.map((s) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                />
              ) : null}
              <FilterSelect
                param="show"
                pageKey="before"
                label="Show"
                options={[
                  { value: "all", label: "All" },
                  { value: "unread", label: "Unread" },
                ]}
              />
            </FilterBar>
            {loaderData.items.length === 0 ? (
              <p className="m-0 rounded-lg border border-dashed border-line px-4 py-8 text-center text-[14px] text-ink-3">
                Nothing here yet.
              </p>
            ) : (
              <ItemGroup className="rounded-lg border border-line bg-surface">
                {loaderData.items.map((item, i) => {
                  const words = notificationWords(item.kind, item.params);
                  const inner = (
                    <ItemContent className="gap-1">
                      <ItemTitle
                        className={
                          item.read_at ? "font-normal text-ink-2" : undefined
                        }
                      >
                        {words.title}
                      </ItemTitle>
                      <ItemDescription>
                        {[
                          words.body,
                          item.school_name,
                          sinceDay(item.created_at),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </ItemDescription>
                    </ItemContent>
                  );
                  return (
                    <Item
                      key={item.id}
                      asChild={Boolean(item.path)}
                      className={
                        i > 0
                          ? "rounded-none border-t border-line"
                          : "rounded-none"
                      }
                    >
                      {item.path ? <Link to={item.path}>{inner}</Link> : inner}
                    </Item>
                  );
                })}
              </ItemGroup>
            )}
            {loaderData.more ? (
              <Button asChild variant="paper" className="self-center">
                <Link to={older(loaderData.more)}>Show older</Link>
              </Button>
            ) : null}
          </section>
        )}
      </main>
    </>
  );
}
