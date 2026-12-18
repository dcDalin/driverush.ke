/**
 * A few chart signs in a row, each with its name and a link to its page: the
 * signs a blog post or guide is talking about, shown where it talks about
 * them. `<SignRow slugs="hospital,parking-place,bus-stop" />` in MDX.
 */
import { Link } from "react-router";

import { SignImage } from "~/components/brand/sign-image";
import { signPageBySlug, signPagePath } from "~/lib/road-sign-pages";

export function SignRow({ slugs }: { slugs: string }) {
  const signs = slugs
    .split(",")
    .map((slug) => signPageBySlug(slug.trim()))
    .filter((sign) => sign !== undefined);
  return (
    <ul className="not-prose my-6 grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-4">
      {signs.map((sign) => (
        <li key={sign.slug}>
          <Link
            to={signPagePath(sign)}
            className="group grid gap-1.5 text-center no-underline outline-none"
          >
            <SignImage
              sign={sign}
              className="aspect-square w-full rounded-xl border border-line group-hover:border-ink-3 group-focus-visible:outline-2 group-focus-visible:outline-rush"
            />
            <span className="text-[13px] leading-snug font-semibold text-ink">
              {sign.name}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
