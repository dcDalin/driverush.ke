/**
 * Form fields built once (after thinkrush `packages/ui/.../forms/create-fields`)
 * and bound to whichever form context supplies `{ control, formState }`:
 * remix-hook-form for forms that post to a route action (`./server`), plain
 * react-hook-form for forms handled in the browser (`./client`). Each field
 * is a shadcn primitive inside a react-hook-form `Controller`, with its
 * label, error and description wired for screen readers.
 */
import {
  AsyncSearchableDropdown,
  type SearchableItem,
} from "@workspace/ui/components/ui/async-searchable-dropdown";
import { Checkbox } from "@workspace/ui/components/ui/checkbox";
import { Input } from "@workspace/ui/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@workspace/ui/components/ui/input-otp";
import { Label } from "@workspace/ui/components/ui/label";
import { SearchableDropdown } from "@workspace/ui/components/ui/searchable-dropdown";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/ui/select";
import { Switch } from "@workspace/ui/components/ui/switch";
import { Textarea } from "@workspace/ui/components/ui/textarea";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import {
  type Control,
  Controller,
  type FieldValues,
  get,
  type UseFormReturn,
} from "react-hook-form";

import { FieldFooter, plainText } from "./common";

type FormContextHook = () => Pick<
  UseFormReturn<FieldValues>,
  "control" | "formState"
>;

type BaseFieldProps = {
  name: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  disabled?: boolean;
};

export type InputFieldProps = BaseFieldProps & {
  inputProps?: Omit<
    React.ComponentProps<"input">,
    "name" | "value" | "onChange" | "onBlur" | "ref"
  >;
};

export type TextareaFieldProps = BaseFieldProps & {
  textareaProps?: Omit<
    React.ComponentProps<"textarea">,
    "name" | "value" | "onChange" | "onBlur" | "ref"
  >;
};

export type SelectOption = { label: string; value: string };

export type SelectFieldProps = BaseFieldProps & {
  options: SelectOption[];
  placeholder?: string;
  triggerClassName?: string;
};

export type SearchableSelectOption = SelectOption & {
  /** A second line, searched too (a branch's town). */
  description?: string;
};

export type SearchableSelectFieldProps = BaseFieldProps & {
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  notFoundPlaceholder?: string;
  /** Makes the field optional: the list's first row, which empties it. */
  clearLabel?: string;
};

export type AsyncSearchableSelectFieldProps = BaseFieldProps & {
  /** The resource route that answers `?q=` with a `SearchAnswer`. */
  href: string;
  /** Names the field's fetcher (one per dropdown on a page). */
  fetcherKey: string;
  /** 0: the list loads as it opens, before anything is typed. */
  minLength?: number;
  placeholder?: string;
  searchPlaceholder?: string;
  hintPlaceholder?: string;
  notFoundPlaceholder?: string;
  /** Tells the form what was picked (its name, for a summary). */
  onPicked?: (item: SearchableItem) => void;
};

export type CheckboxGroupFieldProps = BaseFieldProps & {
  options: SelectOption[];
};

export type OtpFieldProps = BaseFieldProps & {
  length?: number;
  autoFocus?: boolean;
};

export function createFormFields(useFormCtx: FormContextHook, prefix: string) {
  /**
   * The field's own ids. Several forms share a page (a school's dashboard has
   * an "email" in the students, team and profile forms, a "name" per branch),
   * so an id is the name plus `useId()`: labels always point at their own
   * input, and server render and hydration agree.
   */
  function useFieldState(name: string) {
    const uid = React.useId();
    const {
      control,
      formState: { errors },
    } = useFormCtx();
    const error = get(errors, name) as { message?: unknown } | undefined;
    return {
      control: control as Control,
      error: error?.message
        ? plainText(String(error.message))
        : error
          ? "Check this field."
          : null,
      id: `${name}-${uid}`,
      footerId: `${name}-${uid}-footer`,
    };
  }

  function described(
    error: string | null,
    description: React.ReactNode,
    footerId: string,
  ) {
    return error || description ? footerId : undefined;
  }

  function InputField({
    name,
    label,
    description,
    className,
    disabled,
    inputProps,
  }: InputFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            <Input
              id={id}
              aria-invalid={error ? true : undefined}
              aria-describedby={described(error, description, footerId)}
              disabled={disabled}
              {...field}
              value={field.value ?? ""}
              {...inputProps}
            />
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  InputField.displayName = `${prefix}InputField`;

  function TextareaField({
    name,
    label,
    description,
    className,
    disabled,
    textareaProps,
  }: TextareaFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            <Textarea
              id={id}
              aria-invalid={error ? true : undefined}
              aria-describedby={described(error, description, footerId)}
              disabled={disabled}
              {...field}
              value={field.value ?? ""}
              {...textareaProps}
            />
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  TextareaField.displayName = `${prefix}TextareaField`;

  function SelectField({
    name,
    label,
    description,
    className,
    disabled,
    options,
    placeholder,
    triggerClassName,
  }: SelectFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            <Select
              name={name}
              value={field.value ?? ""}
              onValueChange={field.onChange}
              disabled={disabled}
            >
              <SelectTrigger
                id={id}
                ref={field.ref}
                onBlur={field.onBlur}
                aria-invalid={error ? true : undefined}
                aria-describedby={described(error, description, footerId)}
                className={triggerClassName}
              >
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  SelectField.displayName = `${prefix}SelectField`;

  /**
   * A select whose list is searched as they type (`ui/searchable-dropdown`),
   * for a long list or one searched by a second line. The value posts in a
   * hidden input, as the house Select's does.
   */
  function SearchableSelectField({
    name,
    label,
    description,
    className,
    disabled,
    options,
    placeholder,
    searchPlaceholder,
    notFoundPlaceholder,
    clearLabel,
  }: SearchableSelectFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            <input type="hidden" name={name} value={field.value ?? ""} />
            <SearchableDropdown
              ref={field.ref}
              id={id}
              plain
              items={options}
              value={field.value ?? ""}
              onSelect={(item) => field.onChange(item?.value ?? "")}
              onBlur={field.onBlur}
              clearLabel={clearLabel}
              selectPlaceholder={placeholder}
              searchPlaceholder={searchPlaceholder}
              notFoundPlaceholder={notFoundPlaceholder}
              disabled={disabled}
              aria-invalid={error ? true : undefined}
              aria-describedby={described(error, description, footerId)}
            />
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  SearchableSelectField.displayName = `${prefix}SearchableSelectField`;

  /**
   * A select whose options the server finds as they type
   * (`ui/async-searchable-dropdown`: a keyed fetcher, debounced), for a list
   * that is not on the page (Paystack's banks). The value posts in a hidden
   * input; the chosen item's name is kept for the trigger.
   */
  function AsyncSearchableSelectField({
    name,
    label,
    description,
    className,
    disabled,
    href,
    fetcherKey,
    minLength,
    placeholder,
    searchPlaceholder,
    hintPlaceholder,
    notFoundPlaceholder,
    onPicked,
  }: AsyncSearchableSelectFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    const [picked, setPicked] = React.useState<SearchableItem | null>(null);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => {
          const value = (field.value as string | undefined) ?? "";
          const selected = picked && picked.value === value ? picked : null;
          return (
            <div className={cn("flex flex-col gap-1.5", className)}>
              <Label htmlFor={id}>{label}</Label>
              <input type="hidden" name={name} value={value} />
              <AsyncSearchableDropdown
                ref={field.ref}
                id={id}
                label={typeof label === "string" ? label : name}
                plain
                href={href}
                fetcherKey={fetcherKey}
                minLength={minLength}
                selected={selected}
                onSelect={(item) => {
                  setPicked(item);
                  field.onChange(item.value);
                  onPicked?.(item);
                }}
                onBlur={field.onBlur}
                selectPlaceholder={placeholder}
                searchPlaceholder={searchPlaceholder}
                hintPlaceholder={hintPlaceholder}
                notFoundPlaceholder={notFoundPlaceholder}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={described(error, description, footerId)}
              />
              <FieldFooter
                error={error}
                description={description}
                id={footerId}
              />
            </div>
          );
        }}
      />
    );
  }
  AsyncSearchableSelectField.displayName = `${prefix}AsyncSearchableSelectField`;

  /** A yes/no as a checkbox, with the label beside it. */
  function CheckboxField({
    name,
    label,
    description,
    className,
    disabled,
  }: BaseFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <div className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={field.value === true}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                onBlur={field.onBlur}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={described(error, description, footerId)}
              />
              <Label
                htmlFor={id}
                className="text-[14px] font-medium tracking-normal text-ink normal-case"
              >
                {label}
              </Label>
            </div>
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  CheckboxField.displayName = `${prefix}CheckboxField`;

  /** Several values from a list (an admin's branches), as checkboxes. */
  function CheckboxGroupField({
    name,
    label,
    description,
    className,
    disabled,
    options,
  }: CheckboxGroupFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => {
          const values: string[] = Array.isArray(field.value)
            ? field.value
            : [];
          return (
            <fieldset
              className={cn("flex flex-col gap-2", className)}
              aria-invalid={error ? true : undefined}
              aria-describedby={described(error, description, footerId)}
            >
              <legend className="mb-1 font-display text-[11px] font-bold tracking-wider text-ink-2 uppercase">
                {label}
              </legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {options.map((option) => {
                  const optionId = `${id}-${option.value}`;
                  return (
                    <div key={option.value} className="flex items-center gap-2">
                      <Checkbox
                        id={optionId}
                        checked={values.includes(option.value)}
                        disabled={disabled}
                        onBlur={field.onBlur}
                        onCheckedChange={(checked) =>
                          field.onChange(
                            checked === true
                              ? [...values, option.value]
                              : values.filter(
                                  (value) => value !== option.value,
                                ),
                          )
                        }
                      />
                      <Label
                        htmlFor={optionId}
                        className="text-[14px] font-medium tracking-normal text-ink normal-case"
                      >
                        {option.label}
                      </Label>
                    </div>
                  );
                })}
              </div>
              <FieldFooter
                error={error}
                description={description}
                id={footerId}
              />
            </fieldset>
          );
        }}
      />
    );
  }
  CheckboxGroupField.displayName = `${prefix}CheckboxGroupField`;

  function SwitchField({
    name,
    label,
    description,
    className,
    disabled,
  }: BaseFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={id}>{label}</Label>
              <Switch
                id={id}
                checked={field.value === true}
                onCheckedChange={field.onChange}
                onBlur={field.onBlur}
                disabled={disabled}
                aria-describedby={described(error, description, footerId)}
              />
            </div>
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  SwitchField.displayName = `${prefix}SwitchField`;

  /** A one-time code: one box per digit; pasting the whole code works. */
  function OtpField({
    name,
    label,
    description,
    className,
    disabled,
    length = 6,
    autoFocus,
  }: OtpFieldProps) {
    const { control, error, id, footerId } = useFieldState(name);
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className={cn("flex flex-col gap-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            <InputOTP
              id={id}
              maxLength={length}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="^[0-9]+$"
              autoFocus={autoFocus}
              disabled={disabled}
              value={field.value ?? ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              aria-invalid={error ? true : undefined}
              aria-describedby={described(error, description, footerId)}
            >
              <InputOTPGroup>
                {Array.from({ length }, (_, index) => (
                  <InputOTPSlot
                    key={index}
                    index={index}
                    aria-invalid={error ? true : undefined}
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <FieldFooter
              error={error}
              description={description}
              id={footerId}
            />
          </div>
        )}
      />
    );
  }
  OtpField.displayName = `${prefix}OtpField`;

  return {
    InputField,
    TextareaField,
    SelectField,
    SearchableSelectField,
    AsyncSearchableSelectField,
    CheckboxField,
    CheckboxGroupField,
    SwitchField,
    OtpField,
  };
}
