/**
 * A driving school's billboard beside the theory road: its logo on a white
 * board with its own colour along the top, on two posts, and "Book lessons"
 * where it has a site. The school is the one whose car is on the road this
 * visit (a school's learner always sees their own). A tap is counted
 * (`sponsorLinkClicked`), so a school can be shown what the road sent it.
 */
import { Icon } from "~/components/brand/icon";
import { ArrowOutIcon } from "~/components/brand/icons";
import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorLinkClicked } from "~/lib/board/sponsor-visit";

export function SchoolBillboard({
  sponsor,
  style,
}: {
  sponsor: Sponsor;
  style: React.CSSProperties;
}) {
  const board = (
    <>
      <span
        aria-hidden
        className="block h-1.5 w-full rounded-t-[5px]"
        style={{ background: sponsor.colors.paint }}
      />
      <span className="flex flex-col items-center gap-1.5 px-2 pt-1.5 pb-2">
        <img
          src={sponsor.logo.full}
          alt={sponsor.school}
          loading="lazy"
          decoding="async"
          className="h-7 w-full object-contain"
        />
        {sponsor.url ? (
          <span
            className="flex items-center gap-1 text-[10px] leading-none font-bold tracking-wide whitespace-nowrap uppercase"
            style={{ color: sponsor.colors.ink }}
          >
            Book lessons
            <Icon icon={ArrowOutIcon} size={10} />
          </span>
        ) : null}
      </span>
    </>
  );
  const frame =
    "road-billboard block rounded-[6px] border border-black/15 bg-white shadow-sm outline-none";
  return sponsor.url ? (
    <a
      href={sponsor.url}
      target="_blank"
      rel="noopener"
      style={style}
      onClick={() => sponsorLinkClicked(sponsor, "path")}
      className={`${frame} transition-transform duration-150 ease-snap hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush`}
    >
      {board}
    </a>
  ) : (
    <div style={style} className={frame}>
      {board}
    </div>
  );
}
