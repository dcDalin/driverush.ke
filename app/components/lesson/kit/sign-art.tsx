/**
 * `<SignArt slug="stop" />`: a road sign from our chart, inline in any block
 * (a card, an option, a reading). Names a sign by its page slug
 * (`road-sign-pages.ts`); `npm run lessons:check` fails on an unknown one.
 * `size="stimulus"`: the sign a question is about, large and on its own
 * line above the words (as on a test chart), not a picture in the text.
 */
import { SignImage } from "~/components/brand/sign-image";
import { signPageBySlug } from "~/lib/road-sign-pages";
import { cn } from "~/lib/utils";

export function SignArt({
  slug,
  label,
  size = "md",
}: {
  slug: string;
  /** Accessible name; leave out when the words beside it name the sign. */
  label?: string;
  size?: "sm" | "md" | "lg" | "stimulus";
}) {
  const sign = signPageBySlug(slug);
  if (!sign) return null;
  return (
    <SignImage
      sign={sign}
      label={label}
      className={cn(
        "aspect-square rounded-soft align-middle",
        size === "stimulus" ? "mx-auto mb-3 block w-40" : "inline-block",
        size === "sm" && "w-14",
        size === "md" && "w-20",
        size === "lg" && "w-28",
      )}
    />
  );
}
