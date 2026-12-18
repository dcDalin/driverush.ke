/**
 * `/account/notifications` (owner, 2026-11-30): every notification of the
 * signed-in person, all schools and their own, newest first, a page at a
 * time (`?before=`), filtered to one school (`?school=`) or the unread.
 * About one person: never cached.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { data, Link, useLocation } from "react-router";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import { Streamed } from "~/components/data/streamed";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PageHero } from "~/components/page/page-hero";
import {
  listMyNotifications,
  notificationCursor,
  type NotificationRow,
  readNotificationCursor,
} from "~/database/notifications";
import { listMySchools } from "~/database/schools/queries";
import { KeepMenu, useKeptMenu } from "~/lib/auth/menu-kept";
import { getRequestClient } from "~/lib/auth/require.server";
import { notificationWords } from "~/lib/notifications/kinds";
import { sinceDay } from "~/lib/progress/format";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/account-notifications";

export function meta() {
  return [
    { title: "Notifications | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

const PAGE = 30;
const UUID = /^[0-9a-f-]{36}$/i;

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  const school = url.searchParams.get("school");
  const show = url.searchParams.get("show") === "unread" ? "unread" : "all";
  const before = url.searchParams.get("before");
  const schoolId = school && UUID.test(school) ? school : null;
  const cursor = readNotificationCursor(before);
  // The page's frame: the schools (the filter), quick. The notifications
  // stream in behind their place (owner, 2026-12-05): the list this phone
  // kept for the same filters, the bell's for the plain view, else rows.
  const schools = await listMySchools(supabase);
  const list = stream(
    listMyNotifications(supabase, {
      schoolId,
      unreadOnly: show === "unread",
      ...cursor,
      limit: PAGE,
    }).then((items) => ({
      items,
      more: items.length === PAGE ? notificationCursor(items.at(-1)!) : null,
    })),
  );
  return data(
    {
      signedIn: true as const,
      userId: caller.userId,
      schools: schools.map((s) => ({ id: s.id, name: s.name })),
      list,
      // Which list this is, for the one kept on the phone.
      scope: `${schoolId ?? "all"}|${show}|${before ?? ""}`,
      plain: schoolId === null && show === "all" && cursor.before === null,
    },
    { headers },
  );
}

type List = { items: NotificationRow[]; more: string | null };

/** The bell's kept answer (`use-notifications.ts`): its newest rows. */
const BELL_PATH = "/api/me/notifications";

/**
 * The list's place while it streams: the one this phone kept for these
 * filters (exact), else for the plain view the bell's newest (the same
 * rows), else three skeleton rows in a notification row's own frame.
 */
function ListHeld({
  userId,
  scope,
  plain,
  older,
}: {
  userId: string;
  scope: string;
  plain: boolean;
  older: (at: string) => string;
}) {
  const kept = useKeptMenu<List>(userId, "inbox", scope);
  const bell = useKeptMenu<{ items: NotificationRow[] }>(
    plain ? userId : null,
    "bell",
    BELL_PATH,
  );
  if (kept) return <NotificationList list={kept} older={older} />;
  if (bell)
    return (
      <NotificationList
        list={{ items: bell.items, more: null }}
        older={older}
      />
    );
  return (
    <SkeletonGroup label="Loading your notifications">
      <ItemGroup aria-hidden className={cn(ACCOUNT_CARD, "overflow-hidden")}>
        {Array.from({ length: 3 }, (_, n) => (
          <Item key={n} className={cn(ROW, n > 0 && "border-t border-line")}>
            <ItemContent className="gap-1">
              {/* The title (13.5px) and a line of what and when (12px). */}
              <span className="flex h-[18.56px] items-center">
                <Skeleton className="h-3 w-3/5 rounded-full bg-line" />
              </span>
              <span className="flex h-[16.5px] items-center">
                <Skeleton className="h-2.5 w-4/5 rounded-full bg-line" />
              </span>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </SkeletonGroup>
  );
}

/** A row's frame, shared with the skeleton. */
const ROW = "rounded-none px-6 py-4";

/** The notifications, or that there are none, and the way to older ones. */
function NotificationList({
  list,
  older,
}: {
  list: List;
  older: (at: string) => string;
}) {
  return (
    <>
      {list.items.length === 0 ? (
        <p
          className={cn(
            ACCOUNT_CARD,
            "m-0 px-6 py-12 text-center text-[15px] text-ink-3",
          )}
        >
          Nothing here yet.
        </p>
      ) : (
        <ItemGroup className={cn(ACCOUNT_CARD, "overflow-hidden")}>
          {list.items.map((item, i) => {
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
                  {[words.body, item.school_name, sinceDay(item.created_at)]
                    .filter(Boolean)
                    .join(" · ")}
                </ItemDescription>
              </ItemContent>
            );
            return (
              <Item
                key={item.id}
                asChild={Boolean(item.path)}
                className={cn(ROW, i > 0 && "border-t border-line")}
              >
                {item.path ? <Link to={item.path}>{inner}</Link> : inner}
              </Item>
            );
          })}
        </ItemGroup>
      )}
      {list.more ? (
        <Button
          asChild
          variant="paper"
          className="self-center rounded-full px-6"
        >
          <Link to={older(list.more)}>Show older</Link>
        </Button>
      ) : null}
    </>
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
  if (!loaderData.signedIn) {
    return (
      <AccountPage>
        <AccountSignIn
          title={<em>Notifications</em>}
          body="Sign in to see what happened at your schools and on your pass."
        />
      </AccountPage>
    );
  }
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={<em>Notifications</em>}
        lede="What happened at your schools and on your pass."
        actions={
          <Button asChild variant="paper" className="rounded-full px-6">
            <Link to="/account/notifications/settings">Settings</Link>
          </Button>
        }
      />
      <AccountColumn width="wide">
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
        <Streamed
          resolve={loaderData.list}
          fallback={
            <ListHeld
              userId={loaderData.userId}
              scope={loaderData.scope}
              plain={loaderData.plain}
              older={older}
            />
          }
        >
          {(list) => (
            <>
              <KeepMenu
                userId={loaderData.userId}
                part="inbox"
                scope={loaderData.scope}
                value={list}
              />
              <NotificationList list={list} older={older} />
            </>
          )}
        </Streamed>
      </AccountColumn>
    </AccountPage>
  );
}
