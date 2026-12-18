/**
 * `/account/invites` (owner, 2026-12-03: learners "need to be able to know
 * what's up"): the learner's invite link with copy, WhatsApp and the
 * phone's share sheet, the reward in one line, how many friends joined and
 * got a pass, the days earned, and each friend as "Mark K." with where
 * they are. Read with `my_referrals`; nothing here changes anything (the
 * days come with a friend's payment, in the database). `docs/invites.md`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CopyIcon, WhatsappIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { data, Link } from "react-router";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import { InviteShare } from "~/components/account/invite-share";
import { Streamed } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import { getMyReferrals } from "~/database/referrals/referrals";
import { KeepMenu, useKeptMenu } from "~/lib/auth/menu-kept";
import { getRequestClient } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { CLAIM_HOURS, inviteUrl, REWARD_DAYS } from "~/lib/invites/code";
import { kenyaDates } from "~/lib/kenya-dates";
import { appOrigin } from "~/lib/server/app-origin.server";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/account-invites";

export function meta() {
  return [
    { title: "Invite friends | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  // The link and the friends stream in behind their cards' place (owner,
  // 2026-12-05): what this phone kept last time, else a skeleton.
  const origin = appOrigin();
  const referrals = stream(
    getMyReferrals(supabase).then((r) => ({
      ...r,
      link: inviteUrl(r.code, origin),
    })),
  );
  return data(
    { signedIn: true as const, userId: caller.userId, referrals },
    { headers },
  );
}

type Referrals = Awaited<ReturnType<typeof getMyReferrals>> & {
  link: string;
};

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

/** A tally's frame, shared with the skeleton. */
const TALLY =
  "flex flex-col-reverse items-center gap-0.5 rounded-2xl bg-paper-2/60 px-2 py-3 text-center";
const TALLY_LABELS = ["Joined", "Got a pass", "Days earned"] as const;
const LINK_LINE =
  "Send it to friends learning to drive. It is free for them to start.";
const NO_FRIENDS =
  "No friends yet. When someone makes an account through your link, they show here.";

/** One number of the three: the label read first, the number shown big. */
function Tally({ label, value }: { label: string; value: number }) {
  return (
    <div className={TALLY}>
      <dt className="text-[12.5px] leading-tight text-ink-3">{label}</dt>
      <dd className="m-0 font-display text-[26px] leading-none font-bold text-ink tabular-nums">
        {value}
      </dd>
    </div>
  );
}

/** The link and the friends, once read (or as this phone kept them). */
function InviteCards({ link, joined, paid, daysEarned, friends }: Referrals) {
  return (
    <>
      <section
        aria-labelledby="invite-link-heading"
        className={cn(ACCOUNT_CARD, "flex flex-col gap-4 p-6")}
      >
        <div className="flex flex-col gap-1">
          <h2
            id="invite-link-heading"
            className="m-0 font-display text-[19px] font-bold tracking-tight"
          >
            Your link
          </h2>
          <p className="m-0 text-[14px] text-ink-3">{LINK_LINE}</p>
        </div>
        <InviteShare url={link} surface="account_invites" />
      </section>

      <section
        aria-labelledby="invite-friends-heading"
        className={cn(ACCOUNT_CARD, "flex flex-col gap-4 p-6")}
      >
        <h2
          id="invite-friends-heading"
          className="m-0 font-display text-[19px] font-bold tracking-tight"
        >
          Your friends
        </h2>
        <dl className="m-0 grid grid-cols-3 gap-2">
          <Tally label="Joined" value={joined} />
          <Tally label="Got a pass" value={paid} />
          <Tally label="Days earned" value={daysEarned} />
        </dl>
        {friends.length ? (
          <ul
            aria-label="Friends you invited"
            className="m-0 flex list-none flex-col p-0"
          >
            {friends.map((friend, i) => (
              <li
                key={`${friend.joinedAt}-${i}`}
                className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold text-ink">
                    {/\s/.test(friend.name) ? friend.name : `@${friend.name}`}
                  </span>
                  <span className="text-[13px] text-ink-3">
                    Joined {DATE.format(new Date(friend.joinedAt))}
                  </span>
                </div>
                {friend.paidAt ? (
                  <Badge variant="green">Got a pass: +{REWARD_DAYS} days</Badge>
                ) : (
                  <Badge variant="outline">No pass yet</Badge>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[14px] text-ink-2">{NO_FRIENDS}</p>
        )}
      </section>
    </>
  );
}

/**
 * The cards' place while they stream: what this phone kept last time
 * (exact), else their frames with the words drawn for real and only what
 * is read as skeleton: the link, its buttons (real buttons, filled in),
 * the three numbers and the friends (the sentence most learners see,
 * drawn as bars in its own lines).
 */
function InvitesHeld({ userId }: { userId: string }) {
  const kept = useKeptMenu<Referrals>(userId, "invites");
  if (kept) return <InviteCards {...kept} />;
  const filled =
    "pointer-events-none rounded-full border-transparent bg-line text-transparent shadow-none dr-skeleton disabled:opacity-100";
  return (
    <SkeletonGroup label="Loading your invites" className="contents">
      <section
        aria-hidden
        className={cn(ACCOUNT_CARD, "flex flex-col gap-4 p-6")}
      >
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-display text-[19px] font-bold tracking-tight">
            Your link
          </h2>
          <p className="m-0 text-[14px] text-ink-3">{LINK_LINE}</p>
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled tabIndex={-1} className={filled}>
              <Icon icon={CopyIcon} size={16} />
              Copy link
            </Button>
            <Button type="button" disabled tabIndex={-1} className={filled}>
              <Icon icon={WhatsappIcon} size={16} />
              Send on WhatsApp
            </Button>
          </div>
        </div>
      </section>
      <section
        aria-hidden
        className={cn(ACCOUNT_CARD, "flex flex-col gap-4 p-6")}
      >
        <h2 className="m-0 font-display text-[19px] font-bold tracking-tight">
          Your friends
        </h2>
        <dl className="m-0 grid grid-cols-3 gap-2">
          {TALLY_LABELS.map((label) => (
            <div key={label} className={TALLY}>
              <dt className="text-[12.5px] leading-tight text-ink-3">
                {label}
              </dt>
              <dd className="m-0 flex h-[26px] items-center">
                <Skeleton className="h-5 w-8 rounded-lg bg-line" />
              </dd>
            </div>
          ))}
        </dl>
        <p className="m-0 text-[14px] text-ink-2">
          <span className="dr-skeleton rounded-full bg-line box-decoration-clone text-transparent">
            {NO_FRIENDS}
          </span>
        </p>
      </section>
    </SkeletonGroup>
  );
}

export default function AccountInvites({ loaderData }: Route.ComponentProps) {
  useRevalidateOnSession();
  const title = (
    <>
      Invite <em>friends</em>
    </>
  );
  const lede = `When a friend you invite gets a pass, you get ${REWARD_DAYS} days of the full course free.`;
  if (!loaderData.signedIn) {
    return (
      <AccountPage>
        <AccountSignIn
          title={title}
          body={`${lede} Sign in to get your link.`}
        />
      </AccountPage>
    );
  }
  return (
    <AccountPage>
      <PageHero size="md" title={title} lede={lede} />
      <AccountColumn>
        <Streamed
          resolve={loaderData.referrals}
          fallback={<InvitesHeld userId={loaderData.userId} />}
        >
          {(referrals) => (
            <>
              <KeepMenu
                userId={loaderData.userId}
                part="invites"
                value={referrals}
              />
              <InviteCards {...referrals} />
            </>
          )}
        </Streamed>
        <section className={cn(ACCOUNT_CARD, "flex flex-col gap-2 p-6")}>
          <h2 className="m-0 font-display text-[17px] font-bold tracking-tight">
            How it works
          </h2>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[14px] text-ink-2">
            <li>
              Your friend opens your link and makes a new account within{" "}
              {CLAIM_HOURS} hours.
            </li>
            <li>
              When they buy a pass, of their own or through their school, you
              get {REWARD_DAYS} days of the full course, added after any pass
              you have running. Once per friend.
            </li>
            <li>
              Friends see your name as on the leaderboards, never your email. A
              refunded pass takes the days back.
            </li>
          </ul>
          <Button asChild variant="quiet" className="self-start">
            <Link to="/pass">See what a pass opens</Link>
          </Button>
        </section>
      </AccountColumn>
    </AccountPage>
  );
}
