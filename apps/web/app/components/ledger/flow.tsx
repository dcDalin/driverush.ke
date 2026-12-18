/**
 * How money moved, at a glance (owner, 2026-12-15: "use colours and icons
 * to show what went in, what went out, what was a charge and who it was
 * charged to"). One vocabulary for every money page, the school's Money
 * page and the console's Finance alike:
 *
 *   in         money that is yours: a pass's share, green, an arrow in
 *   out        Paystack paying it to a bank, blue, a bank
 *   driverush  DriveRush's fee off a payment, amber, a percent
 *   paystack   Paystack's fee off a payment, magenta, a percent
 *   refund     money handed back (a refund or a chargeback), red, an arrow out
 *   neutral    a correction by hand, grey
 *
 * A colour never stands alone: every mark has its icon and its words (for
 * screen readers too), and amounts carry their sign. The marks' colours and
 * icons are in flow-style.ts.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { Money } from "@workspace/ui/components/ui/money";
import { money } from "@workspace/ui/lib/money";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import { FLOW, type Flow } from "~/components/ledger/flow-style";

/** A round mark: the flow's icon in its colour, named for screen readers. */
export function FlowMark({
  flow,
  size = 32,
  className,
}: {
  flow: Flow;
  size?: number;
  className?: string;
}) {
  const f = FLOW[flow];
  return (
    <span
      role="img"
      aria-label={f.label}
      title={f.label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border",
        f.chip,
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Icon icon={f.icon} size={Math.round(size * 0.5)} aria-hidden />
    </span>
  );
}

/**
 * One part of a payment, as a small pill: "DriveRush 50% KES 50". The words
 * say who it went to; the colour and icon repeat it.
 */
export function FlowChip({
  flow,
  children,
  className,
}: {
  flow: Flow;
  children: React.ReactNode;
  className?: string;
}) {
  const f = FLOW[flow];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] leading-5 font-semibold whitespace-nowrap",
        f.chip,
        className,
      )}
    >
      <Icon icon={f.icon} size={12} aria-hidden />
      {children}
    </span>
  );
}

/** An amount with its sign and its flow's colour: "+KES 48.50", "−KES 63.50". */
export function FlowAmount({
  flow,
  kes,
  className,
}: {
  flow: Flow;
  kes: number;
  className?: string;
}) {
  const sign = kes > 0 ? "+" : kes < 0 ? "−" : "";
  return (
    <span
      className={cn(
        "font-semibold whitespace-nowrap tabular-nums",
        FLOW[flow].text,
        className,
      )}
    >
      {sign}
      <Money>{money(Math.abs(kes))}</Money>
    </span>
  );
}

/** The marks a page uses, named once above its lines. */
export function FlowLegend({
  flows,
  labels = {},
  className,
}: {
  flows: Flow[];
  labels?: Partial<Record<Flow, string>>;
  className?: string;
}) {
  return (
    <ul
      aria-label="What the colours mean"
      className={cn(
        "m-0 flex list-none flex-wrap gap-x-4 gap-y-2 p-0 text-[13px] text-ink-2",
        className,
      )}
    >
      {flows.map((flow) => (
        <li key={flow} className="inline-flex items-center gap-1.5">
          <FlowMark flow={flow} size={20} />
          {labels[flow] ?? FLOW[flow].label}
        </li>
      ))}
    </ul>
  );
}
