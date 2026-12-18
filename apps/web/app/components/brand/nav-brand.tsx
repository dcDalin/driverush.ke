/**
 * The top bar's brand slot (product team, 2026-12-05; the rule is
 * `~/lib/nav-brand`): the DriveRush logo, the learner's school's logo when
 * their one running pass is a school's, or the pass switcher when more than
 * one runs. The logo and the school's logo go Home; the switcher's menu
 * chooses which pass the app loads (`useSwitchTrack`) and has Home last.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronDownIcon,
  HomeIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/ui/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import {
  trackName,
  trackState,
  useSwitchTrack,
} from "~/components/account/my-passes";
import { Logo } from "~/components/brand/logo";
import { useSignedIn } from "~/components/brand/use-signed-in";
import type { Track } from "~/database/types";
import { useTracks } from "~/lib/auth/entitlement";
import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorById, useCatalog } from "~/lib/board/school-catalog";
import { homeHref } from "~/lib/nav";
import type { NavBrand as Brand } from "~/lib/nav-brand";
import { navBrand } from "~/lib/nav-brand";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

/**
 * A pass's mark: DriveRush's logo for the own track, else the school's,
 * or the school's name (cut to fit) when it has no logo or the logo fails
 * to load: a broken picture's alt text would run over the bar's links.
 */
function TrackMark({
  track,
  schools,
  height,
}: {
  track: Track;
  schools: readonly Sponsor[];
  height: number;
}) {
  const logo = track.school_id
    ? sponsorById(track.school_slug, schools)?.logo.full
    : undefined;
  const [failed, setFailed] = React.useState<string | null>(null);
  // An error before hydration fires no `onError`: check on mount too.
  const check = React.useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth === 0 && logo) setFailed(logo);
    },
    [logo],
  );

  if (!track.school_id) {
    return <Logo variant="plain" height={height} tight themed />;
  }
  // A school the catalog no longer lists (not public now), or no picture.
  if (!logo || failed === logo) {
    return (
      <span className="block max-w-[45vw] truncate font-display text-[17px] font-semibold text-ink sm:max-w-xs">
        {trackName(track)}
      </span>
    );
  }
  return (
    <img
      ref={check}
      src={logo}
      alt={trackName(track)}
      data-school-logo={track.school_slug ?? undefined}
      onError={() => setFailed(logo)}
      style={{ height }}
      className="w-auto max-w-[45vw] min-w-0 object-contain sm:max-w-[200px]"
    />
  );
}

/** The switcher: the pass in use as its mark, a menu of the running ones. */
function PassSwitcher({
  brand,
  schools,
  home,
}: {
  brand: Extract<Brand, { kind: "switcher" }>;
  schools: readonly Sponsor[];
  home: string;
}) {
  const { ask, busy, dialog } = useSwitchTrack();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            aria-label={`Your pass: ${trackName(brand.chosen)}. Choose a pass`}
            data-nav-brand="switcher"
            className="h-10 gap-1.5 rounded-full px-2"
          >
            <TrackMark track={brand.chosen} schools={schools} height={28} />
            <Icon
              icon={ChevronDownIcon}
              size={14}
              className="shrink-0 text-ink-3"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72 max-w-[90vw]">
          <DropdownMenuLabel>Your passes</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {brand.tracks.map((track) => (
            <DropdownMenuItem
              key={track.track_id}
              disabled={track.chosen}
              onSelect={() => ask(track)}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">
                  {trackName(track)}
                </span>
                <span className="text-[12px] text-ink-3">
                  {track.chosen ? "In use" : trackState(track)}
                </span>
              </span>
              {track.chosen ? (
                <Icon icon={CheckIcon} size={16} className="shrink-0" />
              ) : null}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link prefetch={linkPrefetch()} to={home}>
              <Icon icon={HomeIcon} size={16} />
              Home
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  );
}

/** The slot as drawn for a given rule's answer (kept apart for its test). */
export function NavBrandView({
  brand,
  schools,
  home,
}: {
  brand: Brand;
  schools: readonly Sponsor[];
  home: string;
}) {
  if (brand.kind === "switcher") {
    return <PassSwitcher brand={brand} schools={schools} home={home} />;
  }
  const school = brand.kind === "school" ? brand.track : null;
  return (
    <Link
      prefetch={linkPrefetch()}
      to={home}
      aria-label={school ? `${trackName(school)} home` : "DriveRush home"}
      data-nav-brand={brand.kind}
      className={cn("outline-none", school && "flex items-center")}
    >
      {school ? (
        <TrackMark track={school} schools={schools} height={30} />
      ) : (
        <Logo variant="plain" height={30} tight themed />
      )}
    </Link>
  );
}

export function NavBrand() {
  const signedIn = useSignedIn();
  const tracks = useTracks();
  const schools = useCatalog();
  return (
    <NavBrandView
      brand={navBrand(signedIn ? tracks : [])}
      schools={schools}
      home={homeHref(signedIn)}
    />
  );
}
