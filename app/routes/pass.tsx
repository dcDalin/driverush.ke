/**
 * `/pass`: buy the full course (owner, 2026-11-25), and how a learner joins a
 * driving school (owner, 2026-11-30: pay to join).
 *
 *   On your own        KES 1,200, 60 days, on their own progress (owner,
 *                      2026-12-03; the price is the plan's)
 *   Through a school   the school's own price (no ceiling), 60 days: the
 *                      school whose invite they opened (`?invite=<link>`,
 *                      from the account menu or the invite email), a school
 *                      waiting for them, one they are enrolled with (renew),
 *                      or the school whose code they typed (`?code=HELTZ`)
 *   30 more days       KES 300, on their own pass, once it has had one
 *
 * Several passes run at once, each with its own board progress. A learner
 * with a pass running is told so before paying for another: the new one has
 * its own 60 days and its own progress, starting from where they are now.
 * Renewing the same pass adds the days after it ends. A school that released
 * a learner whose pass with it still runs can invite them back: they rejoin
 * free (`rejoin`).
 *
 * Paying starts a payment in the database and sends the learner to Paystack
 * (`~/lib/payments/pass-flow.server.ts`); they come back to /pass/done.
 * `?level=` is the level they were on, to go back to.
 */
import type * as React from "react";
import { data, Form, Link, redirect } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import {
  kes,
  MoreDays,
  OfferCardSkeleton,
  OwnPass,
  OwnPassPreview,
  SchoolPass,
} from "~/components/account/pass-offers";
import { Streamed, StreamError } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import { PassCompare } from "~/components/pass/compare";
import { SchoolJoinInfo } from "~/components/pass/school-join-info";
import { SchoolPicker } from "~/components/pass/school-picker";
import type { SearchableItem } from "~/components/ui/async-searchable-dropdown";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Skeleton, SkeletonGroup } from "~/components/ui/skeleton";
import {
  listMyPassOffers,
  listPassPlans,
  passSchoolByCode,
  shareOf,
} from "~/database/billing/checkout";
import { getSupabaseServerEnv } from "~/database/env.server";
import { acceptSchoolInvite } from "~/database/learner/school-invites";
import { listMyTracks } from "~/database/learner/tracks";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { COURSE_LEVELS, levelById } from "~/lib/board/curriculum";
import { mediaUrl } from "~/lib/board/school-catalog";
import { BOARD_PATH, levelHref } from "~/lib/board-guides";
import { readFormIntent } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import { beginCheckout } from "~/lib/payments/pass-flow.server";
import { appOrigin } from "~/lib/server/app-origin.server";
import { stream } from "~/lib/stream";
import { cn } from "~/lib/utils";
import { BuyPassSchema, SchoolCodeSchema } from "~/schemas/billing";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/pass";

export function meta() {
  return [
    { title: "Get the full course | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

const LEVEL = /^[a-z0-9-]{1,60}$/;

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const level = url.searchParams.get("level") ?? "";
  const back = LEVEL.test(level) && levelById(level) ? level : undefined;
  if (!caller.signedIn) {
    // The price before the account (plans are public): a guest sees what a
    // pass opens and costs, and signs in only to pay.
    const plans = await listPassPlans(supabase);
    const own = plans.find((p) => p.code === "learner_pass");
    return data({ state: "signed-out" as const, own }, { headers });
  }

  const typed = url.searchParams.get("code");
  const code = typed ? SchoolCodeSchema.safeParse(typed) : null;
  const inviteParam = IdSchema.safeParse(url.searchParams.get("invite"));
  const invite = inviteParam.success ? inviteParam.data : null;
  // The page's frame: the plans (the price and what a pass opens) and the
  // learner's passes (a pass running, the 30 more days): both quick. The
  // schools (invites, enrolments) stream in behind a skeleton of the cards
  // under them (owner, 2026-12-05).
  const [plans, tracks] = await Promise.all([
    listPassPlans(supabase),
    listMyTracks(supabase),
  ]);
  const plan = (c: string) => plans.find((p) => p.code === c);
  const ownTrack = tracks.find((t) => t.school_id === null);
  const schoolsRead = stream(
    Promise.all([
      listMyPassOffers(supabase),
      code?.success ? passSchoolByCode(supabase, code.data) : null,
    ]).then(([offers, codeOffer]) =>
      mySchools({
        offers,
        codeOffer,
        code: code?.success ? code.data : null,
        invite,
      }),
    ),
  );
  // A school in the address (its invite, its code) is what the learner came
  // for: read it with the frame, so its card paints at once. Otherwise the
  // schools stream (most learners have none waiting).
  const schools =
    invite !== null || code?.success ? await schoolsRead : schoolsRead;
  return data(
    {
      state: "ok" as const,
      level: back,
      own: plan("learner_pass"),
      school: plan("school_pass"),
      // The extension is for their own pass, once it has had one.
      more: ownTrack?.pass_ends_at ? plan("learner_extension") : undefined,
      ownEndsAt:
        ownTrack?.running && ownTrack.pass_ends_at
          ? ownTrack.pass_ends_at
          : null,
      running: tracks
        .filter((t) => t.running && t.pass_ends_at)
        .map((t) => ({
          name: t.school_name,
          endsAt: t.pass_ends_at as string,
        })),
      invite,
      typed: typed ?? "",
      code: code?.success ? code.data : null,
      schools,
    },
    { headers },
  );
}

/** The learner's schools on the page: their offers, a school by its code. */
function mySchools({
  offers,
  codeOffer,
  code,
  invite,
}: {
  offers: Awaited<ReturnType<typeof listMyPassOffers>>;
  codeOffer: Awaited<ReturnType<typeof passSchoolByCode>>;
  code: string | null;
  invite: string | null;
}) {
  return {
    offers,
    inviteMissing: invite !== null && !offers.some((o) => o.link_id === invite),
    codeOffer,
    // The school found by its code, as the school search draws it.
    picked:
      codeOffer && code
        ? {
            value: code,
            label: codeOffer.school_name,
            description: [
              [...new Set(codeOffer.branches.map((b) => b.town))]
                .filter(Boolean)
                .join(", "),
              code,
            ]
              .filter(Boolean)
              .join(" · "),
            imageUrl: codeOffer.logo
              ? mediaUrl(getSupabaseServerEnv().SUPABASE_URL, codeOffer.logo)
              : null,
          }
        : null,
  };
}

/** What the streamed part of the page holds. */
type Mine = ReturnType<typeof mySchools>;

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const formData = await request.formData();
  // Back with a school whose pass still runs: no payment.
  if (readFormIntent(formData) === "rejoin") {
    const linkId = IdSchema.safeParse(formData.get("linkId"));
    if (!linkId.success)
      return dataWithError({ ok: false as const }, "Reload and try again.", {
        status: 400,
        headers,
      });
    const joined = await acceptSchoolInvite(supabase, linkId.data);
    if (joined.error)
      return dataWithError({ ok: false as const }, joined.error, { headers });
    return dataWithSuccess(
      { ok: true as const },
      "You are back with your school.",
      { headers },
    );
  }
  if (readFormIntent(formData) !== "buy") {
    return dataWithError({ ok: false as const }, "Reload and try again.", {
      status: 400,
      headers,
    });
  }
  const { errors, data: values } = await validateForm(formData, BuyPassSchema);
  if (errors || !values) {
    return dataWithError(
      { ok: false as const, errors },
      "Check the highlighted fields.",
      { headers },
    );
  }
  // Paystack sends the learner back to the configured site, never to the
  // request's Host (`appOrigin`).
  const started = await beginCheckout(supabase, values, appOrigin());
  if (started.error !== null) {
    return dataWithError({ ok: false as const }, started.error, { headers });
  }
  // Off to Paystack's page; it sends them back to /pass/done.
  return redirect(started.data.url, { headers });
}

const dateSaid = (iso: string) =>
  new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

export default function Pass({ loaderData }: Route.ComponentProps) {
  // Signed in from the sheet (an invite link opened signed out): read again.
  useRevalidateOnSession();
  if (loaderData.state === "signed-out") {
    const own = loaderData.own;
    if (!own) {
      return (
        <AccountPage>
          <AccountSignIn
            title={
              <>
                Get the <em>full course</em>
              </>
            }
            body="Sign in first: your pass is kept on your account, on every phone you use."
          />
        </AccountPage>
      );
    }
    return (
      <AccountPage>
        <PageHero
          size="md"
          title={
            <>
              Get the <em>full course</em>
            </>
          }
          lede={`All ${COURSE_LEVELS.length} board levels and the mocks, all 13 theory chapters and unlimited sign rounds. On your own, or through your driving school.`}
        />
        <AccountColumn>
          <PassCompare
            price={`KES ${own.price_kes.toLocaleString("en-KE")}`}
            days={own.days}
          />
          <OwnPassPreview price={own.price_kes} days={own.days} />
          <p className="m-0 rounded-3xl border border-line bg-surface px-6 py-5 text-[15px] leading-relaxed text-ink-2">
            <strong className="block font-display text-[17px] text-ink">
              Learning at a driving school?
            </strong>
            Sign in, then find it here by its name or DriveRush code: your
            school sets the price and sees your progress. Ask the school to add
            you on DriveRush first: joining by yourself costs a little more.
          </p>
          <p className="m-0 text-center text-[13.5px] leading-relaxed text-pretty text-ink-3">
            You pay on Paystack&apos;s page: approve the M-Pesa prompt on your
            phone, or use a card.
          </p>
        </AccountColumn>
      </AccountPage>
    );
  }
  const d = loaderData;
  const back = d.level ? levelHref(d.level) : BOARD_PATH;
  const days = d.own?.days ?? 60;
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={
          <>
            Get the <em>full course</em>
          </>
        }
        lede="Pick how you pay. Through your driving school, or on your own."
      />
      <AccountColumn>
        <PassCompare
          price={
            d.own ? `KES ${d.own.price_kes.toLocaleString("en-KE")}` : null
          }
          days={days}
        />
        {d.running.length > 0 && (
          <div className="rounded-3xl border border-success-line bg-success-soft px-5 py-4 text-[14.5px] leading-relaxed text-success-strong">
            {d.running.map((r) => (
              <p key={r.name ?? "own"} className="m-0 font-semibold">
                You already have{" "}
                {r.name ? `a pass with ${r.name}` : "your own pass"} that ends
                in {daysLeft(r.endsAt, Date.now())} ({dateSaid(r.endsAt)}).
              </p>
            ))}
            <p className="m-0 mt-1">
              Another pass is a second one: its own {days} days and its own
              progress, starting from where you are now. You choose which one to
              play from your account menu.
            </p>
          </div>
        )}
        {d.schools instanceof Promise ? (
          <Streamed
            resolve={d.schools}
            fallback={
              <PassChoicesSkeleton
                own={Boolean(d.own)}
                more={Boolean(d.more)}
                fee={d.school?.self_enrol_fee_kes ?? 0}
                back={back}
                backLabel={d.level ? "Back to the level" : "Back to the board"}
              />
            }
          >
            {(m) => <PassChoices d={d} m={m} back={back} days={days} />}
          </Streamed>
        ) : d.schools.ok ? (
          // Read with the frame (a school in the address): drawn at once,
          // with no boundary that could show the skeleton first.
          <PassChoices d={d} m={d.schools.value} back={back} days={days} />
        ) : (
          <StreamError />
        )}
      </AccountColumn>
    </AccountPage>
  );
}

type SignedIn = Extract<Route.ComponentProps["loaderData"], { state: "ok" }>;

/** The learner's ways to pay, once their passes and schools are read. */
function PassChoices({
  d,
  m,
  back,
  days,
}: {
  d: SignedIn;
  m: Mine;
  back: string;
  days: number;
}) {
  const now = Date.now();
  const runs = (iso: string | null) => iso !== null && Date.parse(iso) > now;
  // The invite they came to pay first, then other invites, then renewals.
  const ordered = [...m.offers].sort(
    (a, b) =>
      Number(b.link_id === d.invite) - Number(a.link_id === d.invite) ||
      Number(a.linked) - Number(b.linked),
  );
  const typedIsOffered = m.offers.some((o) => o.code === d.code);
  const schoolOffers = d.school
    ? ordered.filter((o) => o.linked || !runs(o.track_ends_at))
    : [];
  const codeOffer =
    d.school && m.codeOffer && !typedIsOffered && d.code
      ? { ...m.codeOffer, code: d.code, days: d.school.days }
      : null;
  // One main action: the first offer on the page carries the rush pill.
  const lead = schoolOffers[0]?.link_id ?? (codeOffer ? "code" : "own");
  // What DriveRush keeps of the school passes shown: each school's own deal
  // (owner, 2026-12-03).
  const shares = new Set(
    [...schoolOffers, ...(codeOffer ? [codeOffer] : [])].map(shareOf),
  );
  const [onlyShare] = shares;
  return (
    <>
      {m.inviteMissing && (
        <p className="m-0 rounded-3xl border border-warning-line bg-warning-soft px-5 py-4 text-[14.5px] leading-relaxed text-warning-strong">
          That school is not taking payments on DriveRush yet, or its invite has
          lapsed. Ask the school, then open the invite again.
        </p>
      )}

      {d.school &&
        ordered.map((o) =>
          !o.linked && runs(o.track_ends_at) ? (
            <Rejoin key={o.link_id} linkId={o.link_id} school={o.school_name} />
          ) : (
            <SchoolPass
              key={o.link_id}
              schoolName={o.school_name}
              code={o.code}
              price={o.price_kes}
              selfEnrolFee={o.self_enrol_fee_kes}
              days={d.school?.days ?? days}
              linkId={o.link_id}
              branchId={o.branch_id}
              branchName={o.branch_name}
              level={d.level}
              featured={o.link_id === d.invite}
              lead={o.link_id === lead}
              renewFrom={
                o.linked && runs(o.track_ends_at) && o.track_ends_at
                  ? dateSaid(o.track_ends_at)
                  : undefined
              }
            />
          ),
        )}

      {codeOffer && (
        <SchoolPass
          schoolName={codeOffer.school_name}
          code={codeOffer.code}
          price={codeOffer.price_kes}
          selfEnrolFee={codeOffer.self_enrol_fee_kes}
          days={codeOffer.days}
          branches={codeOffer.branches}
          level={d.level}
          featured
          lead={lead === "code"}
        />
      )}

      <SchoolFinder
        picked={m.picked}
        typed={d.typed}
        level={d.level}
        notFound={Boolean(d.typed) && !m.codeOffer}
        fee={d.school?.self_enrol_fee_kes ?? 0}
      />

      {d.own && (
        <OwnPass
          price={d.own.price_kes}
          days={d.own.days}
          level={d.level}
          lead={lead === "own"}
          renewFrom={d.ownEndsAt ? dateSaid(d.ownEndsAt) : undefined}
        />
      )}

      {d.more && (
        <MoreDays price={d.more.price_kes} days={d.more.days} level={d.level} />
      )}

      <p className={FOOTNOTE}>
        {PAY_LINE}
        {shares.size === 1 && onlyShare
          ? ` A school pass costs what your school set; DriveRush keeps ${kes(onlyShare)} of it.`
          : shares.size > 1
            ? " A school pass costs what your school set; DriveRush keeps a part agreed with each school."
            : ""}
      </p>
      <Button asChild variant="quiet" className="self-center">
        <Link to={back}>
          {d.level ? "Back to the level" : "Back to the board"}
        </Link>
      </Button>
    </>
  );
}

const FOOTNOTE =
  "m-0 mt-2 text-center text-[13.5px] leading-relaxed text-pretty text-ink-3";
const PAY_LINE =
  "You pay on Paystack's page: approve the M-Pesa prompt on your phone, or use a card.";

/**
 * The rest of the page while the learner's schools are read (only when
 * the address names none, so no school card is expected): "Find my
 * school" with its words and what the school sees drawn for real, their
 * own pass and the 30 more days (the frame knows), the footnote and the
 * way back. Each offer's place is the real card's (`OfferCardSkeleton`).
 */
function PassChoicesSkeleton({
  own,
  more,
  fee,
  back,
  backLabel,
}: {
  own: boolean;
  /** The 30 more days on their own pass (the frame knows). */
  more: boolean;
  fee: number;
  back: string;
  backLabel: string;
}) {
  return (
    <SkeletonGroup label="Loading your passes" className="contents">
      <SchoolFinderFrame
        fee={fee}
        search={<Skeleton className="h-14 w-full rounded-xl" />}
      />
      {own ? <OfferCardSkeleton /> : null}
      {more ? <OfferCardSkeleton /> : null}
      <p className={FOOTNOTE}>{PAY_LINE}</p>
      <Button asChild variant="quiet" className="self-center">
        <Link to={back}>{backLabel}</Link>
      </Button>
    </SkeletonGroup>
  );
}

const daysLeft = (iso: string, now: number) => {
  const n = Math.max(1, Math.ceil((Date.parse(iso) - now) / 86_400_000));
  return n === 1 ? "1 day" : `${n} days`;
};

/** Invited back by a school whose pass still runs: join again, free. */
function Rejoin({ linkId, school }: { linkId: string; school: string }) {
  return (
    <Form
      method="post"
      className={cn(
        ACCOUNT_CARD,
        "flex flex-col gap-3 border-rush/70 p-6 ring-4 ring-rush/10",
      )}
    >
      <h2 className="m-0 font-display text-[19px] font-bold tracking-tight">
        {school} invited you back
      </h2>
      <p className="m-0 text-[15px] leading-relaxed text-ink-2">
        Your {school} pass is still running, so joining again is free. They see
        your progress on that pass again.
      </p>
      <HoneypotInputs />
      <input type="hidden" name="intent" value="rejoin" />
      <input type="hidden" name="linkId" value={linkId} />
      <Button type="submit" variant="rush" size="xl" className="mt-1">
        Rejoin {school}
      </Button>
    </Form>
  );
}

/**
 * "Find my school" (owner, 2026-12-05): a search of the schools that take
 * payments (`SchoolPicker`, by name or code), what joining one means, and
 * the self-enrolment fee. Picking a school puts its code in the address, as
 * a school's shared `?code=` link does; without JavaScript the code is typed
 * into a plain GET form.
 */
function SchoolFinder({
  picked,
  typed,
  level,
  notFound,
  fee,
}: {
  picked: SearchableItem | null;
  typed: string;
  level?: string;
  notFound: boolean;
  fee: number;
}) {
  return (
    <SchoolFinderFrame
      fee={fee}
      search={<SchoolPicker selected={picked} />}
      after={
        <>
          {notFound && (
            <p role="alert" className="m-0 text-[13px] text-danger-strong">
              No school takes payments with that code. Search by its name, or
              check the code with your school.
            </p>
          )}
          <noscript>
            <Form method="get" className="flex gap-2">
              {level && <input type="hidden" name="level" value={level} />}
              <Label htmlFor="school-code" className="sr-only">
                School code
              </Label>
              <Input
                id="school-code"
                name="code"
                defaultValue={typed}
                placeholder="HELTZ"
                autoCapitalize="characters"
                autoComplete="off"
                fieldSize="lg"
                className="min-w-0 flex-1 uppercase"
              />
              <Button
                type="submit"
                variant="paper"
                size="lg"
                className="rounded-full px-5"
              >
                Find my school
              </Button>
            </Form>
          </noscript>
        </>
      }
    />
  );
}

/** "Find my school"'s card: its heading, its line, the search, what joining means. */
function SchoolFinderFrame({
  fee,
  search,
  after,
}: {
  fee: number;
  /** The search (or its skeleton), under the line. */
  search: React.ReactNode;
  /** Under the search: "no school with that code", the no-script form. */
  after?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="find-my-school"
      className={cn(ACCOUNT_CARD, "flex flex-col gap-3 p-6")}
    >
      <h2
        id="find-my-school"
        className="m-0 font-display text-[19px] font-bold tracking-tight text-ink"
      >
        Learning at a driving school?
      </h2>
      <p className="m-0 text-[15px] leading-relaxed text-ink-2">
        Find it by its name or DriveRush code. Your school sets the price and
        sees your progress on that pass.
      </p>
      <div className="mt-1">{search}</div>
      {after}
      <SchoolJoinInfo fee={fee} />
    </section>
  );
}
