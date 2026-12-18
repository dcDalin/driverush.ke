/**
 * Shared MDX component mapping. The MDX provider import source is configured
 * in `vite.config.ts`; every `.mdx` module imports `useMDXComponents` from
 * here at compile time, so any element a post uses without a JSX tag (plain
 * markdown `h1`, `p`, `a`, etc.) flows through these brand-aligned renderers.
 *
 * Blog posts can still import and place brand components inline — this only
 * styles the markdown shapes.
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link } from "react-router";

import { linkPrefetch } from "~/lib/ui/link-prefetch";

type AnchorProps = React.ComponentProps<"a">;

/** Internal links go through React Router so SPA transitions are kept. */
function MdxLink({ href, className, children, ...rest }: AnchorProps) {
  const isInternal = href?.startsWith("/") || href?.startsWith("#");
  const classes = cn(
    "font-semibold text-rush underline decoration-rush/30 underline-offset-[3px] hover:decoration-rush focus-visible:decoration-rush",
    className,
  );

  if (isInternal && href) {
    return (
      <Link prefetch={linkPrefetch()} to={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      className={classes}
      target="_blank"
      rel="noopener noreferrer"
      {...rest}
    >
      {children}
    </a>
  );
}

/**
 * The styled elements, for components that MDX places but that build their own
 * markup (a JSX `<p>` inside a component skips the mapping): use
 * `MDX.p`, `MDX.h2`, `MDX.table` and so on to match the page around them.
 */
export const MDX = {
  h1: ({ children, ...props }: React.ComponentProps<"h1">) => (
    <h1
      {...props}
      className={cn(
        "m-0 mb-6 font-headline text-[clamp(38px,6vw,60px)] leading-[1.02] font-normal tracking-tight text-balance text-ink",
        "[&_em]:text-rush [&_em]:italic",
        props.className,
      )}
    >
      {children}
    </h1>
  ),
  // A table sits in a soft card and scrolls on its own on a phone.
  table: (props: React.ComponentProps<"table">) => (
    <div className="my-8 overflow-x-auto rounded-2xl border border-line bg-surface shadow-[0_2px_0_0_var(--color-paper-lip)]">
      <table
        {...props}
        className="w-full min-w-[520px] border-collapse font-sans text-[14.5px] leading-snug"
      />
    </div>
  ),
  th: (props: React.ComponentProps<"th">) => (
    <th
      {...props}
      className="border-b border-line bg-paper-2 px-4 py-3 text-left text-[12px] font-semibold tracking-wider text-ink-3 uppercase"
    />
  ),
  td: (props: React.ComponentProps<"td">) => (
    <td
      {...props}
      className="border-t border-line-soft px-4 py-3 align-top text-ink-2 first:font-semibold first:text-ink"
    />
  ),
  h2: ({ children, ...props }: React.ComponentProps<"h2">) => (
    <h2
      {...props}
      className={cn(
        "mt-16 mb-4 scroll-mt-24 font-headline text-[clamp(30px,4.2vw,40px)] leading-[1.08] font-normal tracking-tight text-balance text-ink",
        "[&_em]:italic",
        props.className,
      )}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }: React.ComponentProps<"h3">) => (
    <h3
      {...props}
      className={cn(
        "mt-10 mb-3 scroll-mt-24 font-display text-[20px] leading-snug font-semibold tracking-tight text-ink",
        "[&_em]:italic",
        props.className,
      )}
    >
      {children}
    </h3>
  ),
  p: (props: React.ComponentProps<"p">) => (
    <p
      {...props}
      className={cn(
        "my-4 font-sans text-[17px] leading-[1.7] text-pretty text-ink-2",
        props.className,
      )}
    />
  ),
  ul: (props: React.ComponentProps<"ul">) => (
    <ul
      {...props}
      className={cn(
        "my-5 list-none space-y-2.5 pl-1 font-sans text-[17px] leading-[1.65] text-ink-2",
        "[&_li]:relative [&_li]:pl-6",
        "[&_li]:before:absolute [&_li]:before:top-[0.68em] [&_li]:before:left-1 [&_li]:before:size-1.5 [&_li]:before:rounded-full [&_li]:before:bg-ink-3",
        props.className,
      )}
    />
  ),
  ol: (props: React.ComponentProps<"ol">) => (
    <ol
      {...props}
      className={cn(
        "my-5 list-decimal space-y-2.5 pl-7 font-sans text-[17px] leading-[1.65] text-ink-2 marker:font-semibold marker:text-ink-3",
        props.className,
      )}
    />
  ),
  li: (props: React.ComponentProps<"li">) => <li {...props} />,
  a: MdxLink,
  blockquote: (props: React.ComponentProps<"blockquote">) => (
    <blockquote
      {...props}
      className={cn(
        "my-8 rounded-2xl bg-paper-2 px-6 py-5 font-sans text-[18px] leading-relaxed text-ink",
        "[&_p]:m-0 [&_p]:text-[1em] [&_p]:text-ink",
        props.className,
      )}
    />
  ),
  // Room does the separating: a short soft mark, not a rule across the page.
  hr: (props: React.ComponentProps<"hr">) => (
    <hr
      {...props}
      className={cn(
        "mx-auto my-14 h-0 w-16 border-0 border-t-2 border-line",
        props.className,
      )}
    />
  ),
  code: (props: React.ComponentProps<"code">) => (
    <code
      {...props}
      className={cn(
        "rounded-md bg-paper-2 px-1.5 py-0.5 font-mono text-[13px] text-ink",
        props.className,
      )}
    />
  ),
  pre: (props: React.ComponentProps<"pre">) => (
    <pre
      {...props}
      className={cn(
        "my-6 overflow-x-auto rounded-2xl border border-line bg-paper-2 p-4 font-mono text-[13px] leading-relaxed text-ink",
        props.className,
      )}
    />
  ),
  strong: (props: React.ComponentProps<"strong">) => (
    <strong
      {...props}
      className={cn("font-semibold text-ink", props.className)}
    />
  ),
} as const;

/**
 * MDX provider import source hook. The MDX runtime calls this for every
 * compiled `.mdx` module; merging caller-supplied components lets a single
 * post override one element if it ever needs to.
 */
export function useMDXComponents(extra: Record<string, unknown> = {}) {
  return { ...MDX, ...extra };
}
