import { Icon } from "@workspace/ui/components/icons/icon";
import { type IconDef, InfoIcon } from "@workspace/ui/components/icons/icons";
import { SignIcon } from "@workspace/ui/components/icons/sign-glyphs";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type CalloutProps = React.ComponentProps<"div"> & {
  icon?: IconDef;
  iconLabel?: string;
};

/**
 * A highlight for guidance copy, the clean way (owner, 2026-12-03): a soft
 * card on the paper lip, the icon in a round on the left, the words in
 * Inter. Theme tokens throughout, so it reads in both themes.
 */
function Callout({
  className,
  icon = InfoIcon,
  iconLabel,
  children,
  ...props
}: CalloutProps) {
  return (
    <div
      data-slot="callout"
      className={cn(
        "grid grid-cols-[auto_1fr] items-center gap-4 rounded-3xl border border-line bg-surface px-5 py-4 shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
      {...props}
    >
      <span
        aria-label={iconLabel}
        role={iconLabel ? "img" : undefined}
        className="flex size-12 items-center justify-center rounded-full bg-paper-2 text-ink"
      >
        {icon.sign ? (
          <SignIcon name={icon.sign} size={30} />
        ) : (
          <Icon icon={icon} size={22} />
        )}
      </span>
      <div className="text-[16.5px] leading-relaxed text-ink-2">{children}</div>
    </div>
  );
}

export { Callout };
