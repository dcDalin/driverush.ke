/**
 * A searchable dropdown whose options come from the server as the person
 * types: gonasi's `SearchableDropdown` (a shadcn Popover over a shadcn
 * Command, the chosen item's picture, name and line in the trigger), made
 * async with a React Router fetcher.
 *
 * - The trigger is drawn like the house Select (`ui/select`), as tall as
 *   its form's buttons (`ControlSize`).
 * - Each keystroke waits `debounceMs`, then `fetcher.load`s the resource
 *   route at `href` with `?q=`. With `minLength={0}` the list loads as the
 *   dropdown opens (`?q=` empty, at once), so there is something to pick
 *   before anything is typed. A newer load interrupts the one in flight
 *   (React Router cancels it), so an older answer never lands on a newer
 *   query. The fetcher is keyed, so it never touches the page's own loader.
 * - The server filters (`shouldFilter={false}`); the route answers
 *   `{ q, items }` (`SearchableItem[]`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronDownIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/ui/avatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
} from "@workspace/ui/components/ui/command";
import {
  type ControlSizeName,
  useControlSize,
} from "@workspace/ui/components/ui/control-size";
import { FIELD_SIZE } from "@workspace/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { Spinner } from "@workspace/ui/components/ui/spinner";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useFetcher } from "react-router";

export type SearchableItem = {
  value: string;
  label: string;
  description?: string;
  imageUrl?: string | null;
};

/** What a search route answers: the query it answered and what it found. */
export type SearchAnswer = { q: string; items: SearchableItem[] };

export type AsyncSearchableDropdownProps = {
  /** The resource route that answers `?q=` with a `SearchAnswer`. */
  href: string;
  /** Names this dropdown's fetcher (one per dropdown on a page). */
  fetcherKey: string;
  onSelect: (item: SearchableItem) => void;
  /** The chosen item, drawn in the trigger. */
  selected?: SearchableItem | null;
  /** The trigger's id, for its `<Label htmlFor>` (a form field). */
  id?: string;
  /** The trigger's name for screen readers, when no label points at it. */
  label: string;
  /** Leave out the items' pictures (a bank has none). */
  plain?: boolean;
  minLength?: number;
  debounceMs?: number;
  selectPlaceholder?: string;
  searchPlaceholder?: string;
  /** Under the field before they type enough. */
  hintPlaceholder?: string;
  notFoundPlaceholder?: string;
  disabled?: boolean;
  size?: ControlSizeName;
  className?: string;
} & Pick<
  React.ComponentProps<"button">,
  "aria-invalid" | "aria-describedby" | "onBlur"
>;

export const AsyncSearchableDropdown = React.forwardRef<
  HTMLButtonElement,
  AsyncSearchableDropdownProps
>(function AsyncSearchableDropdown(
  {
    href,
    fetcherKey,
    onSelect,
    selected,
    id,
    label,
    plain,
    minLength = 2,
    debounceMs = 250,
    selectPlaceholder = "Pick one",
    searchPlaceholder = "Search",
    hintPlaceholder,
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
  const [query, setQuery] = React.useState("");
  const fetcher = useFetcher<SearchAnswer>({ key: fetcherKey });
  const load = fetcher.load;

  const term = query.trim();
  const enough = term.length >= minLength;

  React.useEffect(() => {
    if (!open || term.length < minLength) return;
    const timer = window.setTimeout(
      () => {
        const url = new URL(href, window.location.origin);
        url.searchParams.set("q", term);
        void load(`${url.pathname}${url.search}`);
      },
      // Nothing typed: the first list at once; a keystroke waits its turn.
      term === "" ? 0 : debounceMs,
    );
    return () => window.clearTimeout(timer);
  }, [open, term, minLength, debounceMs, href, load]);

  // What the latest answer found, if it answered this query; an older
  // answer stays on screen (dimmed) while the new one loads.
  const answer = fetcher.data;
  const items = enough ? (answer?.items ?? []) : [];
  const loading = enough && (fetcher.state !== "idle" || answer?.q !== term);
  const stale = loading && items.length > 0;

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
          aria-label={id ? undefined : label}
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
        <Command shouldFilter={false} label={label}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={searchPlaceholder}
            maxLength={60}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <CommandList
            id={listId}
            className={cn(stale && "opacity-60 transition-opacity")}
          >
            {!enough ? (
              <p className="px-3 py-6 text-center text-sm text-ink-2">
                {hintPlaceholder ??
                  `Type at least ${minLength} letters to search.`}
              </p>
            ) : loading && items.length === 0 ? (
              <CommandLoading>
                <Spinner />
                Searching
              </CommandLoading>
            ) : (
              <>
                <CommandEmpty>{notFoundPlaceholder}</CommandEmpty>
                <CommandGroup>
                  {items.map((item) => (
                    <CommandItem
                      key={item.value}
                      value={item.value}
                      onSelect={() => {
                        onSelect(item);
                        setOpen(false);
                      }}
                    >
                      <ItemFace item={item} plain={plain} />
                      <Icon
                        icon={CheckIcon}
                        size={16}
                        className={cn(
                          "ml-auto shrink-0 text-rush",
                          item.value === selected?.value
                            ? "opacity-100"
                            : "opacity-0",
                        )}
                      />
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
});

/**
 * The trigger drawn like the house Select (`ui/select`), as tall as its
 * form's buttons; taller when the chosen item has a second line.
 */
export function dropdownTriggerClass(
  size: ControlSizeName,
  twoLines: boolean,
): string {
  return cn(
    "flex w-full min-w-0 items-center justify-between gap-2 rounded-soft border-2 border-input bg-surface text-left font-medium text-ink",
    FIELD_SIZE[size],
    twoLines && "h-auto min-h-14 py-2",
    "shadow-xs transition-[border-color,box-shadow] duration-150 ease-snap outline-none",
    "focus-visible:border-rush focus-visible:ring-4 focus-visible:ring-rush/15",
    "data-[state=open]:border-rush data-[state=open]:ring-4 data-[state=open]:ring-rush/15",
    "aria-invalid:border-rush aria-invalid:bg-[color-mix(in_oklab,var(--rush)_6%,var(--surface))] aria-invalid:ring-4 aria-invalid:ring-rush/15",
    "disabled:pointer-events-none disabled:opacity-50",
  );
}

/** An item's picture (or initials), name and line; `plain` leaves the
 * picture out (a branch has none). */
export function ItemFace({
  item,
  plain,
}: {
  item: SearchableItem;
  plain?: boolean;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      {plain ? null : (
        <Avatar className="size-9 border border-line bg-surface">
          {item.imageUrl ? (
            <AvatarImage
              src={item.imageUrl}
              alt=""
              className="object-contain p-0.5"
            />
          ) : null}
          <AvatarFallback className="text-[12px]">
            {initials(item.label)}
          </AvatarFallback>
        </Avatar>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{item.label}</span>
        {item.description ? (
          <span className="truncate text-xs font-normal text-ink-3">
            {item.description}
          </span>
        ) : null}
      </span>
    </span>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}
