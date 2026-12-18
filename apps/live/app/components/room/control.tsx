import { Icon } from "@workspace/ui/components/icons/icon";
import type { IconDef } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";

/** One button of the class's control bar: an icon over a short word. */
export function Control({
  icon,
  label,
  active = false,
  danger = false,
  disabled = false,
  onClick,
}: {
  icon: IconDef;
  label: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <Button
      variant={danger ? "rush" : active ? "ink" : "ghost"}
      aria-pressed={danger ? undefined : active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-auto min-h-11 min-w-16 flex-col gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium",
      )}
    >
      <Icon icon={icon} size={20} />
      {label}
    </Button>
  );
}
