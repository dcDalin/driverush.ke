import { Link } from "react-router";

import {
  SIGN_CLASS_GUIDE,
  SIGN_PAGES,
  signPagePath,
} from "~/lib/road-sign-pages";

/**
 * The written half of a trainer page: how the trainer works, tips, and every
 * sign it covers, linked to its page. The trainers themselves only run in the
 * browser, so without this a crawler sees a loading panel and nothing else.
 *
 * Sits below the player (the product comes first), with the long sign list
 * folded away in a <details>. Serif headings, Inter text and room between,
 * the clean look (owner, 2026-12-03).
 */
export function TrainerGuide({
  name,
  steps,
  tips,
  why,
  codes,
}: {
  /** "the Pelican chart", "3D signs": used inside headings. */
  name: string;
  steps: { title: string; body: string }[];
  tips: string[];
  why: { title: string; body: string[] };
  /** Codes of the signs this trainer drills, in any order. */
  codes: Set<string>;
}) {
  const signs = SIGN_PAGES.filter((s) => s.code && codes.has(s.code));
  const classes = Object.entries(SIGN_CLASS_GUIDE)
    .map(([id, guide]) => ({
      id,
      guide,
      signs: signs.filter((s) => s.category === id),
    }))
    .filter((c) => c.signs.length > 0);

  return (
    <section
      aria-label={`About ${name}`}
      className="mt-20 grid gap-14 text-[17px] leading-[1.7] text-ink-2"
    >
      <div>
        <Heading>How the {name} trainer works</Heading>
        <ol className="m-0 grid list-none gap-4 p-0">
          {steps.map((step, i) => (
            <li key={step.title} className="grid grid-cols-[2.25rem_1fr] gap-3">
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-full bg-paper-2 font-headline text-[19px] text-ink"
              >
                {i + 1}
              </span>
              <p className="m-0">
                <strong className="font-semibold text-ink">
                  {step.title}.
                </strong>{" "}
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <Heading>{why.title}</Heading>
        <div className="grid gap-3">
          {why.body.map((p) => (
            <p key={p} className="m-0">
              {p}
            </p>
          ))}
        </div>
      </div>

      <div>
        <Heading>Tips that make the signs stick</Heading>
        <ul className="m-0 grid list-disc gap-3 pl-5 marker:text-rush">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>

      <details className="group overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-display text-[17px] font-semibold tracking-tight text-ink outline-none hover:bg-paper-2 focus-visible:bg-paper-2 [&::-webkit-details-marker]:hidden">
          All {signs.length} signs in this trainer
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-paper-2 text-[20px] leading-none font-semibold text-rush before:content-['+'] group-open:before:content-['−']"
          />
        </summary>
        <div className="grid gap-6 px-5 pt-1 pb-6">
          {classes.map(({ id, guide, signs: list }) => (
            <div key={id}>
              <h3 className="m-0 mb-1 font-display text-[15px] font-semibold tracking-tight text-ink">
                {guide.label} · {list.length}
              </h3>
              <p className="m-0 mb-3 text-[14px] leading-snug text-ink-3">
                {guide.rule}
              </p>
              <ul className="m-0 grid list-none gap-x-4 gap-y-1.5 p-0 text-[14px] sm:grid-cols-2">
                {list.map((s) => (
                  <li key={s.slug}>
                    <Link
                      to={signPagePath(s)}
                      className="text-ink hover:text-rush hover:underline"
                    >
                      {s.name}
                    </Link>{" "}
                    <span className="text-[12px] text-ink-3 tabular-nums">
                      {s.code}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="m-0 mb-4 font-headline text-[clamp(28px,3.6vw,34px)] leading-[1.1] font-normal tracking-tight text-ink">
      {children}
    </h2>
  );
}
