import { Icon } from "@workspace/ui/components/icons/icon";
import type { IconDef } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

/**
 * One button of the class's control bar: an icon over a short word, with
 * an optional count at its corner. Other props go to the button, so a
 * menu or popover can open from it.
 */
export function Control({
  icon,
  label,
  active = false,
  danger = false,
  count = 0,
  className,
  children,
  ...props
}: {
  icon: IconDef;
  label: string;
  active?: boolean;
  danger?: boolean;
  /** A number to show at the corner (unread, waiting). */
  count?: number;
  children?: ReactNode;
} & Omit<ComponentProps<typeof Button>, "children">) {
  return (
    <Button
      variant={danger ? "rush" : active ? "ink" : "ghost"}
      aria-pressed={danger ? undefined : active}
      className={cn(
        "relative h-auto min-h-11 min-w-14 shrink-0 flex-col gap-1 rounded-xl px-1.5 py-1.5 text-[11px] font-medium sm:min-w-16 sm:px-2",
        className,
      )}
      {...props}
    >
      <Icon icon={icon} size={20} />
      {label}
      {count > 0 ? (
        <span className="absolute top-0.5 right-1 min-w-4 rounded-full bg-rush px-1 text-[10px] leading-4 font-bold text-primary-foreground tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
      {children}
    </Button>
  );
}
