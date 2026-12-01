/**
 * `<SignArt slug="stop" />`: a road sign from our chart, inline in any block
 * (a card, an option, a reading). Names a sign by its page slug
 * (`road-sign-pages.ts`); `npm run lessons:check` fails on an unknown one.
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
  size?: "sm" | "md" | "lg";
}) {
  const sign = signPageBySlug(slug);
  if (!sign) return null;
  return (
    <SignImage
      sign={sign}
      label={label}
      className={cn(
        "inline-block aspect-square rounded-soft align-middle",
        size === "sm" && "w-14",
        size === "md" && "w-20",
        size === "lg" && "w-28",
      )}
    />
  );
}
