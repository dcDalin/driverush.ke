/**
 * The money flows' marks (see flow.tsx): each flow's icon, words and
 * colours, shared by every money page.
 */
import {
  ArrowInIcon,
  ArrowOutIcon,
  BankIcon,
  EditIcon,
  type IconDef,
  PercentIcon,
} from "@workspace/ui/components/icons/icons";

export type Flow =
  "in" | "out" | "driverush" | "paystack" | "refund" | "neutral";

export const FLOW: Record<
  Flow,
  { icon: IconDef; label: string; chip: string; text: string }
> = {
  in: {
    icon: ArrowInIcon,
    label: "Money in",
    chip: "border-success-line bg-success-soft text-success-strong",
    text: "text-success-strong",
  },
  out: {
    icon: BankIcon,
    label: "Paid to a bank",
    chip: "border-info-line bg-info-soft text-info-strong",
    text: "text-info-strong",
  },
  driverush: {
    icon: PercentIcon,
    label: "DriveRush's fee",
    chip: "border-warning-line bg-warning-soft text-warning-strong",
    text: "text-warning-strong",
  },
  paystack: {
    icon: PercentIcon,
    label: "Paystack's fee",
    chip: "border-magenta/30 bg-magenta/10 text-magenta",
    text: "text-magenta",
  },
  refund: {
    icon: ArrowOutIcon,
    label: "Handed back",
    chip: "border-danger-line bg-danger-soft text-danger-strong",
    text: "text-danger-strong",
  },
  neutral: {
    icon: EditIcon,
    label: "Correction",
    chip: "border-line bg-paper-2 text-ink-2",
    text: "text-ink-2",
  },
};
