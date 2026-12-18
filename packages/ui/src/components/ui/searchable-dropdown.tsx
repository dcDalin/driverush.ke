/**
 * A searchable dropdown over a list the page already has: gonasi's
 * `SearchableDropdown` (a shadcn Popover over a shadcn Command), drawn like
 * `AsyncSearchableDropdown` (same trigger, same rows), filtered in the
 * browser by each item's name and line.
 *
 * With `clearLabel` the choice is optional: the list starts with that row,
 * which empties the choice (`onSelect(null)`), and the trigger shows
 * `selectPlaceholder` while nothing is chosen.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronDownIcon,
} from "@workspace/ui/components/icons/icons";
import {
  dropdownTriggerClass,
  ItemFace,
  type SearchableItem,
} from "@workspace/ui/components/ui/async-searchable-dropdown";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/ui/command";
import {
  type ControlSizeName,
  useControlSize,
} from "@workspace/ui/components/ui/control-size";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

export type SearchableDropdownProps = {
  items: SearchableItem[];
  /** The chosen item's value; empty: nothing chosen. */
  value: string;
  onSelect: (item: SearchableItem | null) => void;
  /** The trigger's id, for its `<Label htmlFor>`. */
  id?: string;
  /** The trigger's name for screen readers, when no label points at it. */
  label?: string;
  /** Leave out the items' pictures (a branch has none). */
  plain?: boolean;
  /** Makes the choice optional: the first row, which empties it. */
  clearLabel?: string;
  selectPlaceholder?: string;
  searchPlaceholder?: string;
  notFoundPlaceholder?: string;
  disabled?: boolean;
  size?: ControlSizeName;
  className?: string;
} & Pick<
  React.ComponentProps<"button">,
  "aria-invalid" | "aria-describedby" | "onBlur"
>;

export const SearchableDropdown = React.forwardRef<
  HTMLButtonElement,
  SearchableDropdownProps
>(function SearchableDropdown(
  {
    items,
    value,
    onSelect,
    id,
    label,
    plain,
    clearLabel,
    selectPlaceholder = "Pick one",
    searchPlaceholder = "Search",
    notFoundPlaceholder = "Nothing found.",
    disabled,
    size: ownSize,
    className,
    ...aria
  },
  ref,
) {
  const size = useControlSize(ownSize);
  const listId = React.useId();
  const [open, setOpen] = React.useState(false);
  const selected = items.find((item) => item.value === value) ?? null;

  const choose = (item: SearchableItem | null) => {
    onSelect(item);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
      <PopoverTrigger asChild>
        <button
          ref={ref}
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={label}
          disabled={disabled}
          data-size={size}
          className={cn(
            dropdownTriggerClass(size, Boolean(selected?.description)),
            className,
          )}
          {...aria}
        >
          {selected ? (
            <ItemFace item={selected} plain={plain} />
          ) : (
            <span className="truncate font-normal text-ink-4">
              {selectPlaceholder}
            </span>
          )}
          <Icon
            icon={ChevronDownIcon}
            size={15}
            className="shrink-0 text-ink-3"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <Command label={label ?? selectPlaceholder}>
          <CommandInput
            placeholder={searchPlaceholder}
            maxLength={60}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <CommandList id={listId}>
            <CommandEmpty>{notFoundPlaceholder}</CommandEmpty>
            <CommandGroup>
              {clearLabel ? (
                <CommandItem
                  value={`__none ${clearLabel}`}
                  onSelect={() => choose(null)}
                >
                  <span className="truncate text-ink-2">{clearLabel}</span>
                  <Tick on={!selected} />
                </CommandItem>
              ) : null}
              {items.map((item) => (
                <CommandItem
                  key={item.value}
                  // cmdk filters on value and keywords: the name and the line.
                  value={`${item.label} ${item.value}`}
                  keywords={item.description ? [item.description] : undefined}
                  onSelect={() => choose(item)}
                >
                  <ItemFace item={item} plain={plain} />
                  <Tick on={item.value === selected?.value} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
});

function Tick({ on }: { on: boolean }) {
  return (
    <Icon
      icon={CheckIcon}
      size={16}
      className={cn(
        "ml-auto shrink-0 text-rush",
        on ? "opacity-100" : "opacity-0",
      )}
    />
  );
}
