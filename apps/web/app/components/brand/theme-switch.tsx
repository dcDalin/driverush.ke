import { Icon } from "@workspace/ui/components/icons/icon";
import { MoonIcon, SunIcon } from "@workspace/ui/components/icons/icons";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";

import { setThemeChoice, type ThemeChoice, useThemeChoice } from "~/lib/theme";

const CHOICES: Array<{
  value: ThemeChoice;
  label: string;
  icon?: typeof SunIcon;
}> = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "Auto" },
];

/**
 * Light, dark or the phone's own setting: a small segmented pill. It lives in
 * the site footer and the account menu (owner, 2026-12-03: out of the top
 * bar), never in the games. The console keeps its one-tap `ThemeToggle`.
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const choice = useThemeChoice();
  return (
    <ToggleGroup
      type="single"
      size="sm"
      aria-label="Theme"
      value={choice ?? ""}
      onValueChange={(v) => {
        // Tapping the one already on would clear it: keep it on.
        if (v) setThemeChoice(v as ThemeChoice);
      }}
      className={cn(
        "inline-flex gap-0.5 rounded-full border border-line bg-surface p-0.5",
        className,
      )}
    >
      {CHOICES.map(({ value, label, icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          className="h-8 gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-ink-2 data-[state=on]:text-paper"
        >
          {icon && <Icon icon={icon} size={14} />}
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
