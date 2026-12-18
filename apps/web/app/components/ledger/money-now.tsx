/**
 * Where the money is today (owner, 2026-12-17: "always show what's already
 * gone to their bank, and what Paystack owes"): two tiles above whatever
 * month a money page shows. Everything Paystack has paid to the bank so far
 * with its latest payout, and what Paystack holds and still owes. On a
 * school's Money page (the owner's), on every tab of the console's
 * Finance for the book being read (DriveRush's own, or a school's), and on
 * a school's Payments tab in the console.
 */
import { Money } from "@workspace/ui/components/ui/money";
import { SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import { money } from "@workspace/ui/lib/money";

import { Section, StatTile } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FLOW } from "~/components/ledger/flow-style";
import type { MoneyNow } from "~/database/ledger/statements";
import { daySaid } from "~/lib/ledger/dates";
import type { Settled } from "~/lib/stream";

/** Whose money: the school owner's own, DriveRush's, or a school's read by staff. */
export type MoneyNowWho =
  | { kind: "school" }
  | { kind: "driverush" }
  | { kind: "school-for-staff"; name: string };

const NONE: MoneyNow = {
  paidToBank: 0,
  owed: 0,
  lastPayoutOn: null,
  lastPayoutKes: null,
};

function words(who: MoneyNowWho) {
  switch (who.kind) {
    case "school":
      return {
        bank: "Paid to your bank so far",
        owes: "Paystack owes you now",
        owesNote:
          "Held by Paystack for you, paid two working days after each payment",
      };
    case "driverush":
      return {
        bank: "Paid to our bank so far",
        owes: "Paystack owes us now",
        owesNote: "Collected, not yet paid out",
      };
    case "school-for-staff":
      return {
        bank: `Paid to ${who.name}'s bank so far`,
        owes: `Paystack owes ${who.name} now`,
        owesNote: "Held by Paystack for the school, not yet paid out",
      };
  }
}

/** The line under "Right now": a page with months says they don't move it. */
const DESCRIPTION = {
  months: "Today's figures, whatever month is shown below.",
  plain: "Today's figures from the books.",
} as const;

export function MoneyNowTiles({
  who,
  now,
  under = "months",
}: {
  who: MoneyNowWho;
  now: MoneyNow;
  /** Whether the page below shows a month (the default) or not. */
  under?: keyof typeof DESCRIPTION;
}) {
  const w = words(who);
  return (
    <Section title="Right now" description={DESCRIPTION[under]}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <StatTile
          label={w.bank}
          icon={FLOW.out.icon}
          value={<Money>{money(now.paidToBank)}</Money>}
          note={
            now.lastPayoutOn ? (
              <>
                Last payout <Money>{money(now.lastPayoutKes ?? 0)}</Money> on{" "}
                {daySaid(now.lastPayoutOn)}
              </>
            ) : (
              "No payout yet"
            )
          }
        />
        <StatTile
          label={w.owes}
          icon={FLOW.in.icon}
          value={<Money>{money(now.owed)}</Money>}
          note={w.owesNote}
          tone={now.owed > 0 ? "good" : "neutral"}
        />
      </div>
    </Section>
  );
}

/** The tiles' ghost while today's figures are read. */
export function MoneyNowGhost({
  who,
  under,
}: {
  who: MoneyNowWho;
  under?: keyof typeof DESCRIPTION;
}) {
  return (
    <SkeletonGhost label="Reading today's figures" className="contents">
      <MoneyNowTiles who={who} now={NONE} under={under} />
    </SkeletonGhost>
  );
}

/** The tiles once today's figures are read, their ghost until then. */
export function StreamedMoneyNow({
  who,
  resolve,
  under,
}: {
  who: MoneyNowWho;
  resolve: Promise<Settled<MoneyNow>> | Settled<MoneyNow>;
  under?: keyof typeof DESCRIPTION;
}) {
  return (
    <Streamed
      resolve={resolve}
      fallback={<MoneyNowGhost who={who} under={under} />}
    >
      {(now) => <MoneyNowTiles who={who} now={now} under={under} />}
    </Streamed>
  );
}
