/**
 * When a school's money figures change (owner, 2026-12-15: "let them know
 * the payout numbers are not real time, so they never feel cheated"): a
 * pass the moment it is paid; Paystack's payout two working days later;
 * and DriveRush's check with Paystack twelve times a day (the
 * `payment-payouts` job, ten past every second hour UTC, notifications/functions/
 * notification_jobs.sql). On the Money page and the Passes page.
 */
import { Icon } from "~/components/brand/icon";
import { InfoIcon } from "~/components/brand/icons";
import { cn } from "~/lib/utils";

/** The hours (Nairobi) the payout check runs: ten past every odd hour. */
export const PAYOUT_CHECK_SAID =
  "ten past every odd hour (01:10, 03:10, … 23:10)";

export function PayoutTiming({ className }: { className?: string }) {
  return (
    <aside
      aria-label="When these numbers change"
      className={cn(
        "flex gap-3 rounded-3xl border border-info-line bg-info-soft px-5 py-4 text-[13.5px] leading-relaxed text-ink-2",
        className,
      )}
    >
      <Icon
        icon={InfoIcon}
        size={20}
        className="mt-0.5 shrink-0 text-info-strong"
        aria-hidden
      />
      <div className="min-w-0">
        <p className="m-0 font-semibold text-ink">When these numbers change</p>
        <ul className="m-0 mt-1 flex list-disc flex-col gap-1 pl-4">
          <li>A pass shows here the moment the learner pays.</li>
          <li>
            Paystack pays your share to your bank{" "}
            <strong>two working days after each payment</strong> (not on
            weekends or public holidays): a Friday&apos;s payment reaches you on
            Tuesday.
          </li>
          <li>
            DriveRush checks Paystack for payouts 12 times a day, at{" "}
            {PAYOUT_CHECK_SAID}. So a deposit can be in your bank up to two
            hours before it shows here as &ldquo;Paid to your bank&rdquo;.
          </li>
          <li>
            Until then it shows as &ldquo;Paystack owes you&rdquo;: that money
            is held by Paystack for you, never by DriveRush.
          </li>
        </ul>
      </div>
    </aside>
  );
}
