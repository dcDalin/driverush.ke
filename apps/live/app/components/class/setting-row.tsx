import { Label } from "@workspace/ui/components/ui/label";
import { Switch } from "@workspace/ui/components/ui/switch";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

/**
 * One on/off setting: its name in sentence case, a line saying what it
 * does, the switch at the right. Every switch in the live app is one of
 * these, so they all read and line up the same.
 */
export function SettingRow({
  id,
  title,
  hint,
  checked,
  onChange,
  disabled = false,
  className,
}: {
  id: string;
  title: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <Label
          htmlFor={id}
          className="font-sans text-sm font-medium tracking-normal text-ink normal-case"
        >
          {title}
        </Label>
        {hint ? <p className="mt-0.5 text-xs text-ink-3">{hint}</p> : null}
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        className="mt-0.5 shrink-0"
      />
    </div>
  );
}

/** A heading inside a panel: small, sentence case, never shouting. */
export function PanelHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h3 className={cn("text-sm font-semibold text-ink", className)}>
      {children}
    </h3>
  );
}
