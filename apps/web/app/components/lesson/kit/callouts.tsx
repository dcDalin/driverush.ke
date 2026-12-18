/**
 * Boxes inside a lesson's reading, set apart from the paragraphs:
 *
 *  - `<Rule source="Traffic Act, s. 49">`: what the law says, in its words
 *    or close to them, with where it comes from;
 *  - `<Tip>`: a good driver's habit, worth keeping;
 *  - `<Careful>`: a common mistake, or what goes wrong.
 *
 * Inline pieces (`INLINE_TAGS`): they go anywhere in a `<Teach>` or a
 * reading, never on their own.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  BookIcon,
  CheckIcon,
  WarningIcon,
} from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

function Callout({
  tone,
  icon,
  label,
  children,
  foot,
}: {
  tone: "rule" | "tip" | "careful";
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  children?: React.ReactNode;
  foot?: React.ReactNode;
}) {
  return (
    <aside
      className={cn(
        "not-prose my-1 flex gap-3 rounded-2xl border px-4 py-3",
        tone === "rule" && "border-ink/15 bg-paper-2",
        tone === "tip" && "border-success-line/50 bg-success-soft",
        tone === "careful" && "border-amber/60 bg-amber/12",
      )}
    >
      <Icon
        icon={icon}
        size={20}
        className={cn(
          "mt-0.5 shrink-0",
          tone === "rule" && "text-ink",
          tone === "tip" && "text-success-strong",
          tone === "careful" && "text-amber-lip",
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="lt-eyebrow m-0">{label}</p>
        <div
          className={cn(
            "lt-small text-ink [&_p+p]:mt-2",
            tone === "rule" && "font-headline text-[1.15em] leading-snug",
          )}
        >
          {children}
        </div>
        {foot ? <p className="lt-small m-0 text-ink-2">{foot}</p> : null}
      </div>
    </aside>
  );
}

export function Rule({
  source,
  children,
}: {
  source?: string;
  children?: React.ReactNode;
}) {
  return (
    <Callout
      tone="rule"
      icon={BookIcon}
      label="The rule"
      foot={source ? `From ${source}` : undefined}
    >
      {children}
    </Callout>
  );
}

export function Tip({ children }: { children?: React.ReactNode }) {
  return (
    <Callout tone="tip" icon={CheckIcon} label="Good habit">
      {children}
    </Callout>
  );
}

export function Careful({ children }: { children?: React.ReactNode }) {
  return (
    <Callout tone="careful" icon={WarningIcon} label="Careful">
      {children}
    </Callout>
  );
}
