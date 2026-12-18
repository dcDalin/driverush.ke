/**
 * The username box (onboarding and settings): `@` in front, lower case as
 * it is typed, and whether the name is free, asked as the person stops
 * typing (`/api/username-available`). The form's own check (the zod rule)
 * still runs when it is sent; the database decides in the end.
 */
import { InputField } from "@workspace/ui/components/ui/forms/server";
import * as React from "react";
import { useFetcher } from "react-router";
import { useRemixFormContext } from "remix-hook-form";

import { usernameProblem } from "~/lib/profile/username";

type Answer = { name: string; answer: "ok" | "taken" | "invalid" | "reserved" };

const SAYS: Record<Answer["answer"], string> = {
  ok: "is free",
  taken: "is taken",
  invalid: "does not fit the rule",
  reserved: "is kept for DriveRush",
};

export function UsernameField({
  disabled,
  current,
}: {
  disabled?: boolean;
  /** Their username now (settings): shown as theirs, never asked about. */
  current?: string | null;
}) {
  const { watch, setValue } = useRemixFormContext();
  const value = String(watch("username") ?? "");
  const check = useFetcher<Answer>();
  const name = value.trim().toLowerCase();
  const { load } = check;

  React.useEffect(() => {
    if (!name || name === current || usernameProblem(name)) return;
    const timer = window.setTimeout(() => {
      void load(`/api/username-available?u=${encodeURIComponent(name)}`);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [name, current, load]);

  // Lower case as it is typed: that is how it is saved.
  React.useEffect(() => {
    if (value !== value.toLowerCase())
      setValue("username", value.toLowerCase(), { shouldDirty: true });
  }, [value, setValue]);

  let description = "3 to 20 letters, numbers or _. Others see you by it.";
  if (name && name === current) description = `@${name} is yours.`;
  else if (name && !usernameProblem(name) && check.data?.name === name)
    description = `@${name} ${SAYS[check.data.answer]}.`;

  return (
    <InputField
      name="username"
      label="Username"
      description={description}
      disabled={disabled}
      inputProps={{
        autoComplete: "username",
        autoCapitalize: "none",
        autoCorrect: "off",
        spellCheck: false,
        maxLength: 20,
        placeholder: "mark_kamau",
      }}
    />
  );
}
