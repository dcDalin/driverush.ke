/**
 * The few pieces a help article places in its MDX beside plain markdown:
 *
 *     import { Where, Tip, Careful } from "~/components/help/help-mdx";
 *
 *     <Where path="Students > Add student" />
 *     <Tip>Most schools add a class at once.</Tip>
 *     <Careful>Releasing cannot be undone.</Careful>
 *
 * Buttons and labels are written in bold, exactly as the dashboard shows
 * them, so a reader can find them on screen.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import type * as React from "react";

/**
 * Where it is in the dashboard, as the menu names it: "Students > Add
 * student" reads as a trail of the menu item and the button.
 */
export function Where({ path }: { path: string }) {
  const steps = path.split(">").map((step) => step.trim());
  return (
    <div className="my-6 flex flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-paper-2 px-4 py-3 text-[14.5px] text-ink-2">
      <span className="mr-1 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
        Where
      </span>
      <span className="font-semibold text-ink">Your dashboard</span>
      {steps.map((step) => (
        <span key={step} className="inline-flex items-center gap-1.5">
          <Icon icon={ChevronRightIcon} size={14} className="text-ink-3" />
          <span className="font-semibold text-ink">{step}</span>
        </span>
      ))}
    </div>
  );
}

function Callout({
  variant,
  title,
  children,
}: {
  variant: "info" | "warn" | "ok";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Alert variant={variant} className="my-7">
      <AlertBody>
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{children}</AlertDescription>
      </AlertBody>
    </Alert>
  );
}

/** A shortcut or a habit that saves a call. */
export function Tip({
  title = "Tip",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <Callout variant="ok" title={title}>
      {children}
    </Callout>
  );
}

/** Worth knowing before you start. */
export function Note({
  title = "Good to know",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <Callout variant="info" title={title}>
      {children}
    </Callout>
  );
}

/** Something that cannot be undone, or that costs a student or money. */
export function Careful({
  title = "Careful",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <Callout variant="warn" title={title}>
      {children}
    </Callout>
  );
}
