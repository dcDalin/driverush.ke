/**
 * A school's deal with DriveRush in plain words (owner, 2026-12-03; a
 * percentage since 2026-12-06): the percentage of each pass DriveRush keeps,
 * the school's own price and the lowest price any school may set,
 * Paystack's fee, the self-enrolment fee a learner who joins by themselves
 * pays DriveRush, live classes when the school has them (owner,
 * 2026-12-18: their percentage on top), the term, and that it may change
 * with notice. The one
 * source for the email (`deal-notice.tsx`), the dashboard's Agreement page
 * and the agreement PDF, so all three say the same thing. Pure: no React,
 * no Node or Deno APIs.
 */

export type DealFacts = {
  school: string;
  /** The percentage of each pass's price DriveRush keeps (10 to 50). */
  percent: number;
  /**
   * Live classes (owner, 2026-12-18): the points more of each pass
   * DriveRush keeps to run them; null or absent when the school has none.
   */
  livePercent?: number | null;
  /** The lowest price any school may set (the plan's min_school_price_kes). */
  minPriceKes: number;
  /** Kenyan dates, YYYY-MM-DD. */
  startsOn: string;
  endsOn: string;
  /** DriveRush's note on this deal, if any. */
  note?: string | null;
};

/** "KES 1,200": thousands with commas, the same in Node and Deno. */
export function kesSaid(n: number): string {
  return `KES ${Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "3 December 2026" from a YYYY-MM-DD date, with no time zone to shift it. */
export function daySaid(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTHS[m - 1] ?? ""} ${y}`;
}

/**
 * What DriveRush keeps, in whole shillings, of a pass at `priceKes`: the
 * percentage of the price, rounded down (the part of a shilling stays with
 * the school). Mirrors `private.percent_of` in the database (parity test).
 */
export function cutOf(priceKes: number, percent: number): number {
  return Math.floor((priceKes * percent) / 100);
}

/** "25%". */
export function percentSaid(percent: number): string {
  return `${percent}%`;
}

/**
 * Days live classes stay on once the owner starts them (owner, 2026-12-19),
 * mirroring `private.live_lock_days()` (parity test
 * `apps/web/test/db/live-allowance.test.ts`).
 */
export const LIVE_LOCK_DAYS = 7;

/** What DriveRush keeps in all: the deal and any live classes. */
export function totalPercent(percent: number, livePercent?: number | null) {
  return percent + (livePercent ?? 0);
}

/** "40% of each pass (10% of it for live classes)", or "30% of each pass". */
export function keepsSaid(percent: number, livePercent?: number | null) {
  const total = percentSaid(totalPercent(percent, livePercent));
  return livePercent
    ? `${total} of each pass (${percentSaid(livePercent)} of it for live classes)`
    : `${total} of each pass`;
}

/** The deal, a sentence a line. */
export function dealLines(facts: DealFacts): string[] {
  const live = facts.livePercent ?? 0;
  const total = totalPercent(facts.percent, live);
  const lines = [
    live > 0
      ? `DriveRush keeps ${percentSaid(total)} of the price of each pass a student buys through ${facts.school}: ${percentSaid(facts.percent)} for the pass and ${percentSaid(live)} for live classes.`
      : `DriveRush keeps ${percentSaid(total)} of the price of each pass a student buys through ${facts.school}.`,
    `You set your own price for your students, at least ${kesSaid(facts.minPriceKes)}. There is no ceiling: the other ${percentSaid(100 - total)} of every pass is yours.`,
    "Paystack's fee comes out of your share. Paystack pays your share straight to your bank, about two working days after each payment.",
    // Owner, 2026-12-05: a learner the school did not bring pays DriveRush a
    // self-enrolment fee on top; it is never the school's sale or cost.
    "A learner who finds you on DriveRush and joins without your invite pays DriveRush a self-enrolment fee on top of your price, on each pass, until you enrol them as your student. It never comes out of your share.",
    ...(live > 0
      ? [
          `Live classes are on. The ${percentSaid(live)} for live classes pays for them: each week your school gets hours of live classes from your students' passes, shown on your dashboard. Once they start they stay on for at least ${LIVE_LOCK_DAYS} days; after that you can switch them off there, and hours already paid for stay until those passes end.`,
        ]
      : []),
    `This deal runs from ${daySaid(facts.startsOn)} to ${daySaid(facts.endsOn)}. DriveRush may change it with notice: each change is a new deal, sent to you like this one. If no new deal is set by then, this one carries on.`,
  ];
  if (facts.note) lines.push(`DriveRush's note: ${facts.note}`);
  return lines;
}

/**
 * A worked example at the school's own price, when it has one. The live
 * part is rounded down on its own, as the checkout does.
 */
export function exampleLine(
  percent: number,
  priceKes: number | null,
  livePercent?: number | null,
) {
  if (!priceKes || priceKes <= 0) return null;
  const live = livePercent ? cutOf(priceKes, livePercent) : 0;
  const cut = cutOf(priceKes, percent) + live;
  const keeps =
    live > 0
      ? `${kesSaid(cut)} (${kesSaid(live)} of it for live classes)`
      : kesSaid(cut);
  return `For example, at your price of ${kesSaid(priceKes)}, DriveRush keeps ${keeps} and you get ${kesSaid(priceKes - cut)}, less Paystack's fee.`;
}

/** The email's subject: the first deal, or a change. */
export function dealSubject(facts: DealFacts, first: boolean) {
  const share = percentSaid(totalPercent(facts.percent, facts.livePercent));
  return first
    ? `Your agreement with DriveRush: ${share} of each pass`
    : `Your deal with DriveRush changes: ${share} of each pass from ${daySaid(facts.startsOn)}`;
}

/** The agreement's title, on the page and the PDF. */
export function agreementTitle(school: string) {
  return `${school} and DriveRush: the pass deal`;
}

/** The PDF's file name: "heltz-driverush-deal-2026-12-03.pdf". */
export function agreementFileName(slug: string, startsOn: string) {
  const safe = slug.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "school";
  return `${safe}-driverush-deal-${startsOn.slice(0, 10)}.pdf`;
}

/** A moment (timestamptz) as its Kenyan day: "3 December 2026". */
export function momentSaid(iso: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}
