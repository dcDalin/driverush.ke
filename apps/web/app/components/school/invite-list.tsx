/**
 * A school's invites and where each stands (owner, 2026-12-01): waiting
 * (with the day it expires), expired, accepted, declined or withdrawn, for
 * students and (the owner and staff) the team. Filters by status and kind,
 * a search, a page at a time, all in the address (`vstatus`, `vkind`, `vq`,
 * `vpage`). A waiting or expired invite can be sent again from here, which
 * opens it for another INVITE_DAYS; the console reads it only.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { useNavigation } from "react-router";

import { Streamed } from "~/components/data/streamed";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { PaginationBar } from "~/components/list/pagination-bar";
import { SearchInput } from "~/components/list/search-input";
import {
  type InviteRow,
  INVITES_PAGE_SIZE,
  type listSchoolInvites,
} from "~/database/schools/invites";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { plural } from "~/lib/progress/format";
import {
  expiryWords,
  INVITE_DAYS,
  INVITE_KINDS,
  INVITE_STATUSES,
  inviteDay,
  type InviteStatus,
  sentWords,
  statusBadge,
} from "~/lib/school/invites";
import { MAX_SENDS } from "~/lib/school/student-filters";
import type { Settled } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

export const INVITE_KEYS = ["vstatus", "vkind", "vq", "vpage"] as const;

const KIND = { student: "Student", admin: "Admin", owner: "Owner" } as const;

/** The list's section: its filters, then its rows (`StreamedInvites`). */
export const INVITES_SECTION = "flex flex-col gap-4";

/**
 * The list's head: how long an invite stays open, then the search and the
 * filters (the statuses with their counts) and how many match (`summary`,
 * which a streaming page fills in when it knows).
 */
export function InviteFilters({
  counts,
  team,
  summary,
}: {
  counts: Partial<Record<InviteStatus, number>>;
  team: boolean;
  summary: React.ReactNode;
}) {
  const statuses = INVITE_STATUSES.map((s) =>
    s.value === "all"
      ? s
      : {
          ...s,
          label: `${s.label} (${counts[s.value as InviteStatus] ?? 0})`,
        },
  );
  return (
    <>
      <p className="m-0 text-[14px] text-ink-2">
        An invite stays open {INVITE_DAYS} days after it was last sent. Send it
        again to open it for another {INVITE_DAYS} days.
      </p>
      <FilterBar
        params={["vstatus", "vkind", "vq"]}
        pageKey="vpage"
        search={
          <SearchInput
            param="vq"
            pageKey="vpage"
            label="Search invites"
            placeholder="Search by email"
          />
        }
        summary={summary}
      >
        <FilterSelect
          param="vstatus"
          pageKey="vpage"
          label="Status"
          options={statuses}
        />
        {team ? (
          <FilterSelect
            param="vkind"
            pageKey="vpage"
            label="Who"
            options={INVITE_KINDS}
          />
        ) : null}
      </FilterBar>
    </>
  );
}

/** The list's card, shared with its skeleton. */
const LIST_CARD =
  "overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]";

/** The invites, or that none match, and the pages. */
export function InviteRows({
  invites,
  total,
  page,
  branches,
  canResend,
  path,
}: {
  invites: InviteRow[];
  total: number;
  page: number;
  branches: { id: string; name: string }[];
  canResend: { student: boolean; team: boolean };
  path: string;
}) {
  const navigation = useNavigation();
  const loading =
    navigation.state === "loading" && navigation.location?.pathname === path;
  const branchNames = (ids: string[]) =>
    ids
      .map((id) => branches.find((b) => b.id === id)?.name)
      .filter(Boolean)
      .join(", ");
  return (
    <>
      {invites.length === 0 ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
          No invite matches. Clear the filters to see them all.
        </p>
      ) : (
        <ItemGroup
          aria-busy={loading}
          className={
            loading ? cn(LIST_CARD, "opacity-60 transition-opacity") : LIST_CARD
          }
        >
          {invites.map((invite, i) => (
            <InviteItem
              key={`${invite.kind}:${invite.id}`}
              invite={invite}
              first={i === 0}
              where={branchNames(invite.branch_ids)}
              canResend={
                invite.kind === "student" ? canResend.student : canResend.team
              }
            />
          ))}
        </ItemGroup>
      )}
      <PaginationBar
        page={page}
        pageSize={INVITES_PAGE_SIZE}
        totalCount={total}
        pageKey="vpage"
        noun={["invite", "invites"]}
      />
    </>
  );
}

/**
 * The rows before they are read: as many as the page will hold (the
 * counts say, for the plain and status views), each an invite's frame:
 * the email with its two badges, the line on who sent it, the line on
 * when it closes (owner, 2026-12-05).
 */
export function InviteRowsSkeleton({
  rows,
  total,
  page,
}: {
  rows: number;
  /** How many match, when the counts say: the pages are drawn for real. */
  total: number | null;
  page: number;
}) {
  if (rows === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
        No invite matches. Clear the filters to see them all.
      </p>
    );
  }
  return (
    <SkeletonGroup label="Loading invites" className="contents">
      <ItemGroup aria-hidden className={LIST_CARD}>
        {Array.from({ length: rows }, (_, i) => (
          <Item
            key={i}
            role="listitem"
            className={
              i === 0
                ? "rounded-none"
                : "rounded-none border-t border-line-soft"
            }
          >
            <ItemContent className="gap-1">
              {/* The email, then its two badges: on a phone the badges
                  wrap under the email, from a tablet up they sit beside. */}
              <span className="flex flex-wrap items-center gap-2">
                <span className="flex h-[22px] w-full items-center sm:w-auto">
                  <Skeleton className="h-3.5 w-40 rounded-full bg-line" />
                </span>
                <span className="flex h-[22px] items-center gap-2">
                  <Skeleton className="h-5 w-16 rounded-full bg-line" />
                  <Skeleton className="h-5 w-14 rounded-full bg-line" />
                </span>
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="flex h-[16.5px] items-center">
                  <Skeleton className="h-2.5 w-48 rounded-full bg-line" />
                </span>
                <span className="flex h-[16.5px] items-center">
                  <Skeleton className="h-2.5 w-32 rounded-full bg-line" />
                </span>
              </span>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      {total !== null ? (
        <PaginationBar
          page={page}
          pageSize={INVITES_PAGE_SIZE}
          totalCount={total}
          pageKey="vpage"
          noun={["invite", "invites"]}
        />
      ) : null}
    </SkeletonGroup>
  );
}

function InviteItem({
  invite,
  first,
  where,
  canResend,
}: {
  invite: InviteRow;
  first: boolean;
  where: string;
  canResend: boolean;
}) {
  const badge = statusBadge(invite.status);
  const expiry = expiryWords(invite);
  const answered =
    invite.answered_at && invite.status !== "waiting"
      ? `${badge.label} on ${inviteDay(invite.answered_at)}`
      : null;
  const open = invite.status === "waiting" || invite.status === "expired";
  return (
    <Item
      role="listitem"
      className={
        first ? "rounded-none" : "rounded-none border-t border-line-soft"
      }
    >
      <ItemContent className="gap-1">
        <ItemTitle className="flex flex-wrap items-center gap-2">
          <span className="break-all">{invite.email}</span>
          <Badge variant={badge.variant}>{badge.label}</Badge>
          <Badge variant="outline">{KIND[invite.kind]}</Badge>
        </ItemTitle>
        <ItemDescription className="flex flex-col gap-0.5">
          <span>
            {sentWords(invite)}
            {invite.invited_by_name ? ` by ${invite.invited_by_name}` : ""}
            {where ? ` · ${where}` : ""}
          </span>
          {(expiry ?? answered) ? <span>{expiry ?? answered}</span> : null}
        </ItemDescription>
      </ItemContent>
      {open && canResend ? (
        <ItemActions>
          <SendAgain invite={invite} />
        </ItemActions>
      ) : null}
    </Item>
  );
}

function SendAgain({ invite }: { invite: InviteRow }) {
  const student = invite.kind === "student";
  const intent = student ? "resend-student" : "resend-invite";
  const { busy, pending, sent, submit } = useInlineAction(
    `${student ? "link" : "invite"}:${invite.id}`,
  );
  const count = invite.sent_count + (sent(intent) ? 1 : 0);
  const spent = count >= MAX_SENDS;
  const expired = invite.status === "expired";
  return (
    <Button
      type="button"
      size="sm"
      variant={expired ? "rush" : "ghost"}
      disabled={busy || spent}
      isLoading={pending === intent}
      title={
        spent
          ? `Sent ${MAX_SENDS} times: withdraw it, then add them again`
          : `Sent ${count} of ${MAX_SENDS} times`
      }
      onClick={() =>
        submit(
          student
            ? { intent, linkId: invite.id }
            : { intent, inviteId: invite.id },
        )
      }
    >
      {expired ? "Send again" : "Email again"}
    </Button>
  );
}

/** One page of a school's invites, as the page's loader streams it. */
export type InvitesPage = Awaited<ReturnType<typeof listSchoolInvites>> & {
  page: number;
};

/**
 * The filters at once (the counts come with the page); the invites streamed
 * behind as many rows as the counts say this page holds (owner,
 * 2026-12-05), or this visit's last answer at the address (`seen`). The
 * dashboard's Invites page and the console's tab.
 */
export function StreamedInvites({
  seen,
  counts,
  list,
  expected,
  page,
  branches,
  team,
  canResend,
  path,
}: {
  /** Where this visit keeps its last answer (`useSeen`). */
  seen: string;
  counts: Partial<Record<string, number>>;
  list: Promise<Settled<InvitesPage>>;
  /** How many invites the counts say this view has (`expectedInvites`). */
  expected: number | null;
  page: number;
  branches: { id: string; name: string }[];
  /** The team's invites too (the owner, and staff). */
  team: boolean;
  canResend: { student: boolean; team: boolean };
  path: string;
}) {
  const known = useSeen<InvitesPage>(seen);
  // The rows this page will hold, when the counts say.
  const rows =
    expected === null
      ? 5
      : Math.max(
          0,
          Math.min(
            INVITES_PAGE_SIZE,
            expected - (page - 1) * INVITES_PAGE_SIZE,
          ),
        );
  const drawn = (read: InvitesPage) => (
    <InviteRows
      invites={read.invites}
      total={read.total}
      page={read.page}
      branches={branches}
      canResend={canResend}
      path={path}
    />
  );
  return (
    <section className={INVITES_SECTION}>
      <h2 className="sr-only">Invites</h2>
      <InviteFilters
        counts={counts}
        team={team}
        summary={
          <Streamed
            resolve={list}
            fallback={
              expected !== null ? (
                plural(expected, "invite")
              ) : known ? (
                plural(known.total, "invite")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(read) => plural(read.total, "invite")}
          </Streamed>
        }
      />
      <Streamed
        resolve={list}
        fallback={
          known ? (
            drawn(known)
          ) : (
            <InviteRowsSkeleton rows={rows} total={expected} page={page} />
          )
        }
      >
        {(read) => (
          <>
            <Seen name={seen} value={read} />
            {drawn(read)}
          </>
        )}
      </Streamed>
    </section>
  );
}
