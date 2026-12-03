/**
 * `/account/invites` (owner, 2026-12-03: learners "need to be able to know
 * what's up"): the learner's invite link with copy, WhatsApp and the
 * phone's share sheet, the reward in one line, how many friends joined and
 * got a pass, the days earned, and each friend as "Mark K." with where
 * they are. Read with `my_referrals`; nothing here changes anything (the
 * days come with a friend's payment, in the database). `docs/invites.md`.
 */
import { data, Link } from "react-router";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import { InviteShare } from "~/components/account/invite-share";
import { PageHero } from "~/components/page/page-hero";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { getMyReferrals } from "~/database/referrals/referrals";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { CLAIM_HOURS, inviteUrl, REWARD_DAYS } from "~/lib/invites/code";
import { appOrigin } from "~/lib/server/app-origin.server";
import { cn } from "~/lib/utils";

import type { Route } from "./+types/account-invites";

export function meta() {
  return [
    { title: "Invite friends | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  const referrals = await getMyReferrals(supabase);
  return data(
    {
      signedIn: true as const,
      link: inviteUrl(referrals.code, appOrigin(request)),
      ...referrals,
    },
    { headers },
  );
}

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

/** One number of the three: the label read first, the number shown big. */
function Tally({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse items-center gap-0.5 rounded-2xl bg-paper-2/60 px-2 py-3 text-center">
      <dt className="text-[12.5px] leading-tight text-ink-3">{label}</dt>
      <dd className="m-0 font-display text-[26px] leading-none font-bold text-ink tabular-nums">
        {value}
      </dd>
    </div>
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
  const { link, joined, paid, daysEarned, friends } = loaderData;
  return (
    <AccountPage>
      <PageHero size="md" title={title} lede={lede} />
      <AccountColumn>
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
            <p className="m-0 text-[14px] text-ink-3">
              Send it to friends learning to drive. It is free for them to
              start.
            </p>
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
                      {friend.name}
                    </span>
                    <span className="text-[13px] text-ink-3">
                      Joined {DATE.format(new Date(friend.joinedAt))}
                    </span>
                  </div>
                  {friend.paidAt ? (
                    <Badge variant="green">
                      Got a pass: +{REWARD_DAYS} days
                    </Badge>
                  ) : (
                    <Badge variant="outline">No pass yet</Badge>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-[14px] text-ink-2">
              No friends yet. When someone makes an account through your link,
              they show here.
            </p>
          )}
        </section>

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
