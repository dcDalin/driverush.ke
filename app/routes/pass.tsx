/**
 * `/pass`: buy the full course (owner, 2026-11-25), and how a learner joins a
 * driving school (owner, 2026-11-30: pay to join).
 *
 *   On your own        a calendar month, or three (owner, 2026-12-06), at
 *                      the price the DriveRush su set or their live offer
 *                      (the launch's KES 10 month), the list price struck out
 *   Through a school   the school's own price for a month: the school whose
 *                      invite they opened (`?invite=<link>`: only that
 *                      school's pass, DriveRush never competes with it), a
 *                      school waiting for them, one they are enrolled with
 *                      (renew), or one they found (`?code=HELTZ`)
 *
 * Own passes come first: joining a school by yourself is the fallback, never
 * the pitch (owner, 2026-12-06). "I go to a driving school" opens a card that
 * says to ask the school to add them (no fee), then the search, and a picked
 * school's card says the whole total with the self-enrolment fee.
 *
 * One pass at a time on each progress: while a pass runs, its card says when
 * they can renew instead of a button. A school that released a learner whose
 * pass with it still runs can invite them back: they rejoin free (`rejoin`).
 *
 * Paying starts a payment in Supabase (the Edge Function `payments`,
 * `startCheckout`), which sends the learner to Paystack; they come back to
 * /pass/done.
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
  OfferCardSkeleton,
  OwnPass,
  OwnPassPreview,
  SchoolPass,
} from "~/components/account/pass-offers";
import { Icon } from "~/components/brand/icon";
import { ChevronDownIcon } from "~/components/brand/icons";
import { Streamed, StreamError } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import { PassCompare } from "~/components/pass/compare";
import {
  type InvitedSchool,
  SchoolInviteHeader,
  SchoolInvitePass,
} from "~/components/pass/school-invite";
import { SchoolJoinInfo } from "~/components/pass/school-join-info";
import { SchoolPicker } from "~/components/pass/school-picker";
import type { SearchableItem } from "~/components/ui/async-searchable-dropdown";
import { Button } from "~/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Money } from "~/components/ui/money";
import { Skeleton, SkeletonGroup } from "~/components/ui/skeleton";
import {
  getSelfEnrolFee,
  listMyPassOffers,
  listPassPrices,
  type MyPassOffer,
  passSchoolByCode,
  percentOf,
} from "~/database/billing/checkout";
import { startCheckout } from "~/database/billing/paystack-changes";
import { getSupabaseServerEnv } from "~/database/env.server";
import { acceptSchoolInvite } from "~/database/learner/school-invites";
import { listMyTracks } from "~/database/learner/tracks";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import { COURSE_LEVELS, levelById } from "~/lib/board/curriculum";
import { mediaUrl } from "~/lib/board/school-catalog";
import { loadSchoolProfiles } from "~/lib/board/school-catalog.server";
import { BOARD_PATH, levelHref } from "~/lib/board-guides";
import { readFormIntent } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import { kenyaDates } from "~/lib/kenya-dates";
import { daysLeftSaid } from "~/lib/pass/months";
import { appOrigin } from "~/lib/server/app-origin.server";
import { stream } from "~/lib/stream";
import { cn } from "~/lib/utils";
import { BuyPassSchema, SchoolCodeSchema } from "~/schemas/billing";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/pass";

export function meta({ loaderData }: Route.MetaArgs) {
  // An invite is the school's page: its name in the tab.
  const d = loaderData?.state === "ok" ? loaderData : null;
  const read =
    d && !(d.schools instanceof Promise) && d.schools.ok
      ? d.schools.value
      : null;
  const invited = read?.offers.find((o) => o.link_id === d?.invite);
  return [
    {
      title: invited
        ? `Join ${invited.school_name} | DriveRush`
        : "Get the full course | DriveRush",
    },
    { name: "robots", content: "noindex" },
  ];
}

const LEVEL = /^[a-z0-9-]{1,60}$/;

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const level = url.searchParams.get("level") ?? "";
  const back = LEVEL.test(level) && levelById(level) ? level : undefined;
  if (!caller.signedIn) {
    // The price before the account (prices are public): a guest sees what a
    // pass opens and costs, and signs in only to pay.
    const own = await listPassPrices(supabase);
    return data({ state: "signed-out" as const, own }, { headers });
  }

  const typed = url.searchParams.get("code");
  const code = typed ? SchoolCodeSchema.safeParse(typed) : null;
  const inviteParam = IdSchema.safeParse(url.searchParams.get("invite"));
  const invite = inviteParam.success ? inviteParam.data : null;
  // The page's frame: today's prices, the self-enrolment fee and the
  // learner's passes (which one runs): all quick. The schools (invites,
  // enrolments) stream in behind a skeleton of the cards under them (owner,
  // 2026-12-05).
  const [own, fee, tracks] = await Promise.all([
    listPassPrices(supabase),
    getSelfEnrolFee(supabase),
    listMyTracks(supabase),
  ]);
  const ownTrack = tracks.find((t) => t.school_id === null);
  const now = Date.now();
  const schoolsRead = stream(
    Promise.all([
      listMyPassOffers(supabase),
      code?.success ? passSchoolByCode(supabase, code.data) : null,
    ]).then(async ([offers, codeOffer]) =>
      mySchools({
        offers,
        codeOffer,
        code: code?.success ? code.data : null,
        invite,
        invitedSchool: await invitedSchoolOf(
          supabase,
          offers.find((o) => o.link_id === invite),
        ),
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
      own,
      fee,
      // Time still runs on their own progress (a pass, free time, a friend's
      // days): they renew once it ends (owner, 2026-12-06).
      ownEndsAt:
        ownTrack?.pass_ends_at && Date.parse(ownTrack.pass_ends_at) > now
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

/**
 * The school of the invite the learner opened, as its own page draws it:
 * its logo, tagline and the town of their branch (owner, 2026-12-11: an
 * invite is the school and one button). The school's public profile comes
 * from the board's few-minute read, found by the slug its code gives.
 */
async function invitedSchoolOf(
  supabase: Awaited<ReturnType<typeof getRequestClient>>["supabase"],
  offer: MyPassOffer | undefined,
): Promise<InvitedSchool | null> {
  if (!offer) return null;
  const [byCode, profiles] = await Promise.all([
    passSchoolByCode(supabase, offer.code),
    loadSchoolProfiles(),
  ]);
  const profile = byCode ? profiles.get(byCode.school_slug) : undefined;
  const branch = byCode?.branches.find((b) => b.id === offer.branch_id);
  return {
    logo:
      profile?.logo ??
      (byCode?.logo
        ? {
            src: mediaUrl(getSupabaseServerEnv().SUPABASE_URL, byCode.logo),
            width: 160,
            height: 160,
          }
        : null),
    tagline: profile?.tagline ?? null,
    town: branch?.town ?? null,
  };
}

/** The learner's schools on the page: their offers, a school by its code. */
function mySchools({
  offers,
  codeOffer,
  code,
  invite,
  invitedSchool,
}: {
  offers: MyPassOffer[];
  codeOffer: Awaited<ReturnType<typeof passSchoolByCode>>;
  code: string | null;
  invite: string | null;
  invitedSchool: InvitedSchool | null;
}) {
  return {
    offers,
    invitedSchool,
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
  const started = await startCheckout(
    supabase,
    {
      plan: values.plan,
      level: values.level,
      ...(values.plan === "school_pass"
        ? {
            linkId: values.linkId,
            schoolCode: values.schoolCode,
            branchId: values.branchId,
          }
        : {}),
    },
    appOrigin(),
  );
  if (started.error !== null) {
    return dataWithError({ ok: false as const }, started.error, { headers });
  }
  // Off to Paystack's page; it sends them back to /pass/done.
  return redirect(started.data.url, { headers });
}

const dateSaid = (iso: string) =>
  kenyaDates({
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
    const month = own[0];
    if (!month) {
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
          lede={`All ${COURSE_LEVELS.length} board levels and the mocks, all 13 theory chapters and unlimited sign rounds, a month at a time.`}
        />
        <AccountColumn>
          <PassCompare price={kes(month.price_kes)} months={month.months} />
          {own.map((pass, i) => (
            <OwnPassPreview
              key={pass.code}
              pass={pass}
              lead={i === 0}
              now={Date.now()}
            />
          ))}
          <p className="m-0 rounded-3xl border border-line bg-surface px-6 py-5 text-[15px] leading-relaxed text-ink-2">
            <strong className="block font-display text-[17px] text-ink">
              Learning at a driving school?
            </strong>
            Ask your school to add you on DriveRush: you pay only their price.
            If they have not, sign in and find it here by its name or DriveRush
            code; joining by yourself adds a DriveRush fee.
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
  const month = d.own[0];
  // An invite opened: the school and one button, nothing else (owner,
  // 2026-12-11). Its school is read with the frame, never streamed.
  const read =
    d.schools instanceof Promise || !d.schools.ok ? null : d.schools.value;
  const invited = read?.offers.find((o) => o.link_id === d.invite);
  if (read && invited) {
    return (
      <InvitePage
        d={d}
        offer={invited}
        school={read.invitedSchool}
        back={back}
      />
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
        lede="A month at a time, on your own or through your driving school."
      />
      <AccountColumn>
        <PassCompare
          price={month ? kes(month.price_kes) : null}
          months={month?.months ?? 1}
        />
        {d.running.length > 0 && (
          <div className="rounded-3xl border border-success-line bg-success-soft px-5 py-4 text-[14.5px] leading-relaxed text-success-strong">
            {d.running.map((r) => (
              <p key={r.name ?? "own"} className="m-0 font-semibold">
                {r.name ? `Your pass with ${r.name}` : "Your own pass"} runs to{" "}
                {dateSaid(r.endsAt)} ({daysLeftSaid(r.endsAt, Date.now())}{" "}
                left).
              </p>
            ))}
            <p className="m-0 mt-1">
              You renew a pass once it ends. A pass through a driving school is
              a separate one, with its own progress: you choose which to play
              from your account menu.
            </p>
          </div>
        )}
        {d.schools instanceof Promise ? (
          <Streamed
            resolve={d.schools}
            fallback={
              <PassChoicesSkeleton
                own={d.own.length}
                back={back}
                backLabel={d.level ? "Back to the level" : "Back to the board"}
              />
            }
          >
            {(m) => <PassChoices d={d} m={m} back={back} />}
          </Streamed>
        ) : d.schools.ok ? (
          // Read with the frame (a school in the address): drawn at once,
          // with no boundary that could show the skeleton first.
          <PassChoices d={d} m={d.schools.value} back={back} />
        ) : (
          <StreamError />
        )}
      </AccountColumn>
    </AccountPage>
  );
}

type SignedIn = Extract<Route.ComponentProps["loaderData"], { state: "ok" }>;

/**
 * `/pass?invite=`: the invited school's page (owner, 2026-12-11: learners
 * the school sent were lost in the compare card and the other passes). The
 * school's logo and name, its price and Pay; a pass with it that still runs
 * says when to renew, a released learner rejoins free. Their own pass, if
 * it runs, is one quiet line: the school's is a separate one.
 */
function InvitePage({
  d,
  offer,
  school,
  back,
}: {
  d: SignedIn;
  offer: MyPassOffer;
  school: InvitedSchool | null;
  back: string;
}) {
  const now = Date.now();
  const runs = (iso: string | null) => iso !== null && Date.parse(iso) > now;
  const rejoin = !offer.linked && runs(offer.track_ends_at);
  return (
    <AccountPage>
      <SchoolInviteHeader
        schoolName={offer.school_name}
        school={school}
        branchName={offer.branch_name}
        verb={offer.linked ? "Renew with" : "Join"}
      />
      <AccountColumn className="max-w-md">
        {rejoin ? (
          <Rejoin linkId={offer.link_id} school={offer.school_name} />
        ) : (
          <SchoolInvitePass
            schoolName={offer.school_name}
            price={offer.price_kes}
            selfEnrolFee={offer.self_enrol_fee_kes}
            linkId={offer.link_id}
            branchId={offer.branch_id}
            level={d.level}
            runsTo={
              offer.linked && offer.track_ends_at && runs(offer.track_ends_at)
                ? dateSaid(offer.track_ends_at)
                : undefined
            }
          />
        )}
        {d.ownEndsAt && !rejoin ? (
          <p className={FOOTNOTE}>
            Your own pass runs to {dateSaid(d.ownEndsAt)} (
            {daysLeftSaid(d.ownEndsAt, now)} left). Your pass with{" "}
            {offer.school_name} is a separate one: you choose which to play from
            your account menu.
          </p>
        ) : null}
        <Button asChild variant="quiet" className="self-center">
          <Link to={back}>Not now</Link>
        </Button>
      </AccountColumn>
    </AccountPage>
  );
}

/** The learner's ways to pay, once their passes and schools are read. */
function PassChoices({ d, m, back }: { d: SignedIn; m: Mine; back: string }) {
  const now = Date.now();
  const runs = (iso: string | null) => iso !== null && Date.parse(iso) > now;
  // Invites first, then renewals. (An invite in the address that matched
  // is its own page, `InvitePage`: only that school's pass.)
  const shown = [...m.offers].sort(
    (a, b) => Number(a.linked) - Number(b.linked),
  );
  const typedIsOffered = m.offers.some((o) => o.code === d.code);
  const codeOffer =
    m.codeOffer && !typedIsOffered && d.code
      ? { ...m.codeOffer, code: d.code }
      : null;
  // One main action: a school that brought them leads; else their own month.
  const firstSchool = shown.find((o) => o.linked || !runs(o.track_ends_at));
  const lead = firstSchool?.link_id ?? (codeOffer ? "code" : "own");
  // What DriveRush keeps of the school passes shown: each school's own deal,
  // a percentage of its price (owner, 2026-12-03 and 2026-12-06).
  const shares = new Set(
    [...shown, ...(codeOffer ? [codeOffer] : [])].map(percentOf),
  );
  const [onlyShare] = shares;
  const ownRunsTo = d.ownEndsAt ? dateSaid(d.ownEndsAt) : undefined;
  return (
    <>
      {m.inviteMissing && (
        <p className="m-0 rounded-3xl border border-warning-line bg-warning-soft px-5 py-4 text-[14.5px] leading-relaxed text-warning-strong">
          That school is not taking payments on DriveRush yet, or its invite has
          lapsed. Ask the school, then open the invite again.
        </p>
      )}

      {shown.map((o) =>
        !o.linked && runs(o.track_ends_at) ? (
          <Rejoin key={o.link_id} linkId={o.link_id} school={o.school_name} />
        ) : (
          <SchoolPass
            key={o.link_id}
            schoolName={o.school_name}
            code={o.code}
            price={o.price_kes}
            selfEnrolFee={o.self_enrol_fee_kes}
            linkId={o.link_id}
            branchId={o.branch_id}
            branchName={o.branch_name}
            level={d.level}
            lead={o.link_id === lead}
            runsTo={
              o.linked && runs(o.track_ends_at) && o.track_ends_at
                ? dateSaid(o.track_ends_at)
                : undefined
            }
          />
        ),
      )}

      {d.own.map((pass) => (
        <OwnPass
          key={pass.code}
          pass={pass}
          level={d.level}
          lead={lead === "own" && pass.months === 1}
          runsTo={ownRunsTo}
          now={now}
        />
      ))}

      <SchoolFinder
        picked={m.picked}
        typed={d.typed}
        level={d.level}
        notFound={Boolean(d.typed) && !m.codeOffer}
        fee={d.fee}
        open={Boolean(d.code) || Boolean(d.typed)}
      >
        {codeOffer && (
          <SchoolPass
            schoolName={codeOffer.school_name}
            code={codeOffer.code}
            price={codeOffer.price_kes}
            selfEnrolFee={codeOffer.self_enrol_fee_kes}
            branches={codeOffer.branches}
            level={d.level}
            featured
            lead={lead === "code"}
          />
        )}
      </SchoolFinder>

      <p className={FOOTNOTE}>
        {PAY_LINE}
        {shares.size === 1 && onlyShare
          ? ` A school pass costs what your school set; DriveRush keeps ${onlyShare}% of it.`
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
 * the address names none, so no school card is expected): their own passes
 * (the frame knows how many), "I go to a driving school" closed, the
 * footnote and the way back. Each offer's place is the real card's.
 */
function PassChoicesSkeleton({
  own,
  back,
  backLabel,
}: {
  own: number;
  back: string;
  backLabel: string;
}) {
  return (
    <SkeletonGroup label="Loading your passes" className="contents">
      {Array.from({ length: own }, (_, i) => (
        <OfferCardSkeleton key={i} />
      ))}
      <div className={cn(ACCOUNT_CARD, "p-6")}>
        <Skeleton className="h-6 w-56 rounded-full" />
      </div>
      <p className={FOOTNOTE}>{PAY_LINE}</p>
      <Button asChild variant="quiet" className="self-center">
        <Link to={back}>{backLabel}</Link>
      </Button>
    </SkeletonGroup>
  );
}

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
 * "I go to a driving school" (owner, 2026-12-06: self-enrolment is the
 * fallback, never the pitch): closed until asked, it says to ask the school
 * to add them (they pay only the school's price), then offers the search of
 * the schools that take payments (`SchoolPicker`, by name or code) and what
 * joining means. Picking a school puts its code in the address, as a
 * school's shared `?code=` link does, and its card (`children`) says the
 * whole total with the self-enrolment fee. Without JavaScript the code is
 * typed into a plain GET form.
 */
function SchoolFinder({
  picked,
  typed,
  level,
  notFound,
  fee,
  open,
  children,
}: {
  picked: SearchableItem | null;
  typed: string;
  level?: string;
  notFound: boolean;
  fee: number;
  /** Open at once: a school is in the address. */
  open: boolean;
  /** The picked school's card. */
  children?: React.ReactNode;
}) {
  return (
    <Collapsible
      defaultOpen={open}
      className={cn(ACCOUNT_CARD, "group/finder flex flex-col p-0")}
    >
      <CollapsibleTrigger asChild>
        <Button
          variant="quiet"
          className="h-auto w-full justify-between rounded-3xl px-6 py-5 text-left"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-display text-[18px] font-bold tracking-tight text-ink">
              I go to a driving school
            </span>
            <span className="text-[14px] font-normal text-ink-3">
              Get your pass through your school instead
            </span>
          </span>
          <Icon
            icon={ChevronDownIcon}
            size={20}
            className="shrink-0 transition-transform group-data-[state=open]/finder:rotate-180"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-3 px-6 pb-6">
        <p
          id="find-my-school"
          className="m-0 rounded-2xl border border-success-line bg-success-soft px-4 py-3 text-[15px] leading-relaxed text-success-strong"
        >
          <strong className="font-semibold">
            Best: ask your school to add you on DriveRush.
          </strong>{" "}
          They add your email, you get an invite, and you pay only their price.
          Your school sees your progress.
        </p>
        <p className="m-0 text-[15px] leading-relaxed text-ink-2">
          Not added yet? Find your school by its name or DriveRush code.
          {fee > 0 ? (
            <>
              {" "}
              Joining by yourself adds a <Money>{kes(fee)}</Money> DriveRush fee
              to every month, shown in full before you pay.
            </>
          ) : (
            ""
          )}
        </p>
        <div className="mt-1">
          <SchoolPicker selected={picked} />
        </div>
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
        {children}
        <SchoolJoinInfo fee={fee} />
      </CollapsibleContent>
    </Collapsible>
  );
}
