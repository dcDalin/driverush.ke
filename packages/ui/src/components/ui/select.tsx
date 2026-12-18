import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";

import { type ControlSizeName, useControlSize } from "./control-size";
import { FIELD_SIZE } from "./input";

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;

/**
 * The chosen option's text, marked for {@link SelectTrigger}, which keeps it
 * on one line and cuts it short with an ellipsis. Radix drops a `className`
 * on `Select.Value`, so the trigger styles it.
 */
function SelectValue(
  props: Omit<React.ComponentProps<typeof SelectPrimitive.Value>, "className">,
) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

/**
 * Stamped select trigger — same recipe as {@link Input}: 2px ink border,
 * soft-line shadow at rest, flips to a rush stamp + small nudge on focus/open.
 * Set `aria-invalid` for the error state.
 */
function SelectTrigger({
  className,
  size: own,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  /** Its own size; left out, the size of its form (`ControlSize`). */
  size?: ControlSizeName;
}) {
  const size = useControlSize(own);
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "flex w-full min-w-0 items-center justify-between gap-2 rounded-soft border-2 border-input bg-surface font-medium text-ink",
        // As tall as the buttons beside it (`control-size.tsx`).
        FIELD_SIZE[size],
        "shadow-xs transition-[border-color,box-shadow] duration-150 ease-snap outline-none",
        "data-[placeholder]:font-normal data-[placeholder]:text-ink-4",
        "focus-visible:border-rush focus-visible:ring-4 focus-visible:ring-rush/15",
        "data-[state=open]:border-rush data-[state=open]:ring-4 data-[state=open]:ring-rush/15",
        "disabled:pointer-events-none disabled:opacity-50",
        "aria-invalid:border-rush aria-invalid:bg-[color-mix(in_oklab,var(--rush)_6%,var(--surface))] aria-invalid:ring-4 aria-invalid:ring-rush/15",
        // The value shrinks and ends in an ellipsis rather than spill past
        // the border or push the chevron out.
        "*:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex-1 *:data-[slot=select-value]:truncate *:data-[slot=select-value]:text-left",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <Icon icon={ChevronDownIcon} size={15} className="text-ink-3" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className,
      )}
      {...props}
    >
      <Icon icon={ChevronUpIcon} size={14} />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className,
      )}
      {...props}
    >
      <Icon icon={ChevronDownIcon} size={14} />
    </SelectPrimitive.ScrollDownButton>
  );
}

function SelectContent({
  className,
  children,
  position = "popper",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        className={cn(
          "relative z-50 max-h-[var(--radix-select-content-available-height)] max-w-[var(--radix-select-content-available-width)] min-w-[8rem] overflow-hidden rounded-soft border border-line bg-surface p-1 text-foreground shadow-lg",
          "data-[state=closed]:animate-out data-[state=open]:animate-in",
          "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
          position === "popper" &&
            "data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1",
          className,
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "p-1",
            position === "popper" &&
              "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]",
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn(
        "px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-ink-3 uppercase",
        className,
      )}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-2 py-2 pr-3 pl-8 select-none",
        "text-[14px] font-medium text-ink outline-none",
        "rounded-[8px] data-[highlighted]:bg-paper-2 data-[state=checked]:font-semibold",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      <span className="absolute left-2 flex size-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Icon icon={CheckIcon} size={13} />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("my-1 h-px bg-line", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
