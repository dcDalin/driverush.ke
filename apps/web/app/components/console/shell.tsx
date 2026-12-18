/**
 * The dashboard frame shared by the console and a school's dashboard
 * (thinkrush `admin-layout` + `sidebar`): a side menu
 * that stays put on a wide screen and slides in from a button on a phone, a
 * top bar that says where you are, and the page primitives every dashboard
 * page is built from (`PageHeader`, `Section`, `StatTile`), so spacing and
 * type stay the same from page to page.
 *
 * The look is Brilliant's app (owner, 2026-12-03): calm and clean, a light
 * side menu on the page's own ground, the serif only for the page's title,
 * cards on the paper lip, raised pill buttons, quiet tables and lots of
 * room. A dashboard is an app, not a landing: no `PageHero` sizes here.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowOutIcon,
  ArrowRightIcon,
  type IconDef,
  MenuIcon,
  SignOutIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/ui/avatar";
import { Button } from "@workspace/ui/components/ui/button";
import { FitNumber } from "@workspace/ui/components/ui/fit-number";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/ui/sheet";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link, NavLink, useLocation } from "react-router";
import { toast } from "sonner";

import { Logo } from "~/components/brand/logo";
import { ThemeToggle } from "~/components/brand/theme-toggle";
import { NotificationBell } from "~/components/notifications/notification-bell";
import { OfflineBanner } from "~/components/offline/offline-banner";
import { signOut, useSession } from "~/lib/auth/session";
import { whoIs } from "~/lib/auth/who-is";
import { type ConsoleBadges, consoleNavFor } from "~/lib/console/nav";

/** One page in a dashboard's side menu. */
export type DashPage = {
  id: string;
  label: string;
  to: string;
  icon: IconDef;
  /** One line for the menu's tooltip. */
  description: string;
  /** A count beside the item: what is waiting for someone. */
  badge?: number;
};

export type DashGroup = { label: string | null; pages: DashPage[] };

/** The page a path belongs to: the longest `to` it is at or under. */
export function dashPageAt(
  groups: DashGroup[],
  home: string,
  pathname: string,
): DashPage | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  let best: DashPage | null = null;
  for (const page of groups.flatMap((group) => group.pages)) {
    const under =
      page.to === home
        ? path === home
        : path === page.to || path.startsWith(`${page.to}/`);
    if (under && (!best || page.to.length > best.to.length)) best = page;
  }
  return best;
}

type ShellProps = {
  /** The dashboard's first page, and what the breadcrumb starts with. */
  home: string;
  /** The breadcrumb's first word: "Console", or the school's name. */
  title: string;
  /** The small tag beside the logo. */
  tag: string;
  groups: DashGroup[];
  /** Under the person's name in the menu's foot. */
  roleLabel: string;
  /**
   * Stands in for the dashboard's name in the top bar: a picker of the
   * person's schools (owner, 2026-11-30: people run more than one).
   */
  switcher?: React.ReactNode;
  /** Beside the theme switch: the notification bell. */
  actions?: React.ReactNode;
  children: React.ReactNode;
};

/** The console's frame: its own menu for this person, with live badges. */
export function ConsoleShell({
  su,
  badges,
  children,
}: {
  su: boolean;
  badges: ConsoleBadges;
  children: React.ReactNode;
}) {
  const groups: DashGroup[] = consoleNavFor(su).map((group) => ({
    label: group.label,
    pages: group.pages.map((page) => ({
      ...page,
      badge: page.badge ? badges[page.badge] : 0,
    })),
  }));
  return (
    <DashShell
      home="/console"
      title="Console"
      tag="Console"
      groups={groups}
      roleLabel={su ? "DriveRush su" : "DriveRush admin"}
      actions={<NotificationBell />}
    >
      {children}
    </DashShell>
  );
}

export function DashShell({
  home,
  title,
  tag,
  groups,
  roleLabel,
  switcher,
  actions,
  children,
}: ShellProps) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const { pathname } = useLocation();
  const here = dashPageAt(groups, home, pathname);
  const menu = { home, tag, groups, roleLabel, here };
  return (
    <div className="min-h-screen overflow-x-clip bg-paper text-ink">
      <aside className="hidden border-r border-line-soft bg-paper lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        <SideMenu {...menu} />
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 bg-paper/85 px-4 backdrop-blur-md sm:px-8">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="paper"
                size="icon-sm"
                className="lg:hidden"
                aria-label="Open the menu"
              >
                <Icon icon={MenuIcon} size={16} />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-paper p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <SheetBody className="flex h-full flex-col p-0">
                <SideMenu {...menu} onGo={() => setMenuOpen(false)} />
              </SheetBody>
            </SheetContent>
          </Sheet>
          {/* On a phone only the page's own name: the menu button is beside
              it, and the dashboard's name would squeeze it to a few letters. */}
          <p className="m-0 flex min-w-0 items-center gap-2 text-[14px] text-ink-3">
            {switcher ? (
              <span
                className={cn(
                  "flex min-w-0",
                  here && here.to !== home && "hidden sm:inline-flex",
                )}
              >
                {switcher}
              </span>
            ) : (
              <Link
                to={home}
                className={cn(
                  "truncate hover:text-ink",
                  here && here.to !== home && "hidden sm:inline",
                )}
              >
                {title}
              </Link>
            )}
            {here && here.to !== home ? (
              <>
                <span aria-hidden className="hidden text-ink-4 sm:inline">
                  /
                </span>
                <Link
                  to={here.to}
                  className="truncate font-semibold text-ink hover:text-rush"
                >
                  {here.label}
                </Link>
              </>
            ) : null}
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {actions}
            <Button asChild variant="ghost" size="sm">
              <Link to="/" aria-label="View site">
                <span className="hidden sm:inline">View site</span>
                <Icon icon={ArrowOutIcon} size={14} />
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </header>
        <main className={MAIN}>
          <OfflineBanner />
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * The page column. Cards and tables from the kit (`ui/card`, `ui/table`)
 * take the dashboard's look here: a card's 3px paper lip and big corner,
 * a table as a quiet card with no grey header band. Only what no page sets
 * itself (these beat a part's own classes): never a cell's padding.
 */
const MAIN = [
  "mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 pt-4 pb-20 sm:gap-12 sm:px-8 sm:pt-8",
  // A list sits close under its filters, and its pages close under it.
  "[&>[data-slot=filter-bar]]:-mb-6 sm:[&>[data-slot=filter-bar]]:-mb-8 [&>[data-slot=pagination-bar]]:-mt-5 sm:[&>[data-slot=pagination-bar]]:-mt-6",
  "[&_[data-slot=card]]:rounded-3xl [&_[data-slot=card]]:shadow-[0_3px_0_0_var(--color-paper-lip)]",
  "[&_[data-slot=table-container]]:rounded-3xl [&_[data-slot=table-container]]:px-2 [&_[data-slot=table-container]]:shadow-[0_3px_0_0_var(--color-paper-lip)]",
  "[&_[data-slot=table-head]]:h-11 [&_[data-slot=table-header]]:bg-transparent",
  "[&_[data-slot=table-head]]:text-[13px] [&_[data-slot=table-head]]:font-medium [&_[data-slot=table-head]]:tracking-normal [&_[data-slot=table-head]]:normal-case",
  "[&_[data-slot=table-row]]:border-line-soft",
].join(" ");

function SideMenu({
  home,
  tag,
  groups,
  roleLabel,
  here,
  onGo,
}: {
  home: string;
  tag: string;
  groups: DashGroup[];
  roleLabel: string;
  here: DashPage | null;
  onGo?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <Link
        to={home}
        onClick={onGo}
        aria-label={`${tag} overview`}
        className="flex h-16 shrink-0 items-center gap-2.5 px-6 outline-none"
      >
        <Logo variant="plain" height={26} tight themed />
        <span className="rounded-full bg-paper-2 px-2.5 py-1 text-[11.5px] font-semibold text-ink-2">
          {tag}
        </span>
      </Link>
      <nav
        aria-label={tag}
        className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 pt-4 pb-6"
      >
        {groups.map((group) => (
          <div key={group.label ?? "top"} className="flex flex-col gap-1">
            {group.label ? (
              <p className="m-0 px-3.5 pb-1 text-[12px] font-semibold text-ink-3">
                {group.label}
              </p>
            ) : null}
            {group.pages.map((page) => {
              const active = here?.id === page.id;
              const waiting = page.badge ?? 0;
              return (
                <NavLink
                  key={page.id}
                  to={page.to}
                  end={page.to === home}
                  onClick={onGo}
                  prefetch="intent"
                  title={page.description}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    // The page you are on: a soft pill, as the tab bar's.
                    "flex h-10 items-center gap-3 rounded-full px-3.5 text-[14.5px] outline-none",
                    "transition-colors duration-100 ease-snap focus-visible:outline-2 focus-visible:outline-rush",
                    active
                      ? "bg-paper-2 font-semibold text-ink [&_svg]:text-rush"
                      : "text-ink-2 hover:bg-paper-2/70 hover:text-ink",
                  )}
                >
                  <Icon icon={page.icon} size={18} />
                  <span className="flex-1 truncate">{page.label}</span>
                  {waiting > 0 ? (
                    <span
                      className="rounded-full bg-rush px-1.5 py-0.5 text-[10.5px] leading-none font-bold text-primary-foreground tabular-nums"
                      aria-label={`${waiting} waiting`}
                    >
                      {waiting}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>
      <AccountFooter roleLabel={roleLabel} />
    </div>
  );
}

function AccountFooter({ roleLabel }: { roleLabel: string }) {
  const session = useSession();
  const [busy, setBusy] = React.useState(false);
  const who = session.status === "signed-in" ? whoIs(session.user) : null;
  const email = session.status === "signed-in" ? session.user.email : null;
  return (
    <div className="m-3 flex shrink-0 items-center gap-2.5 rounded-2xl bg-paper-2/70 p-3">
      <Avatar className="size-8">
        {who?.picture && (
          <AvatarImage src={who.picture} alt="" referrerPolicy="no-referrer" />
        )}
        <AvatarFallback>{who?.initial ?? "?"}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-[13px] font-semibold text-ink">
          {who?.fullName ?? email ?? "Signed in"}
        </p>
        <p className="m-0 truncate text-[11.5px] text-ink-3">{roleLabel}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Sign out"
        title="Sign out"
        isLoading={busy}
        onClick={async () => {
          setBusy(true);
          const { flushProgress } = await import("~/lib/progress/sync");
          await flushProgress();
          await signOut();
          toast("You are signed out.");
        }}
      >
        {!busy && <Icon icon={SignOutIcon} size={16} />}
      </Button>
    </div>
  );
}

export type RouteTab = {
  label: string;
  to: string;
  /** Only this address, not the ones under it (a section's first tab). */
  end?: boolean;
  /** What is waiting on that tab. */
  badge?: React.ReactNode;
};

/**
 * Tabs that are pages: each is a link, so the address says which one is
 * open, the back button works, and a modal under a tab keeps it lit.
 */
export function RouteTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: RouteTab[];
}) {
  // On a phone the tabs scroll sideways: keep the open one in sight.
  const navRef = React.useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  React.useEffect(() => {
    navRef.current
      ?.querySelector<HTMLElement>("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  return (
    <nav
      ref={navRef}
      aria-label={label}
      className="-mx-4 shrink-0 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      <ul className="m-0 flex w-max list-none gap-1 rounded-full bg-paper-2/70 p-1">
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end={tab.end}
              prefetch="intent"
              preventScrollReset
              className={({ isActive }) =>
                cn(
                  // The open tab: a white pill on the paper lip, the rest quiet.
                  "flex h-9 items-center gap-1.5 rounded-full px-4 text-[14px] whitespace-nowrap outline-none",
                  "transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-rush",
                  isActive
                    ? "bg-surface font-semibold text-ink shadow-[0_2px_0_0_var(--color-paper-lip)]"
                    : "text-ink-2 hover:text-ink",
                )
              }
            >
              {tab.label}
              {tab.badge}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * A page's title block: what this page is, and its one main action. The
 * title is the serif (its `<em>` italic and in rush), the only serif on a
 * dashboard page; every button in `actions` is a pill.
 */
export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Under the title: badges, a status control. */
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="m-0 font-headline text-[clamp(34px,5vw,46px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_[data-slot=badge]]:align-middle [&_[data-slot=badge]]:font-sans [&_[data-slot=badge]]:tracking-normal [&_em]:text-rush [&_em]:italic">
            {title}
          </h1>
          {description ? (
            <p className="m-0 mt-2.5 max-w-2xl text-[15.5px] leading-relaxed text-pretty text-ink-3">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div
            className={cn(
              "flex shrink-0 flex-wrap items-center gap-2.5",
              PILLS,
            )}
          >
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </header>
  );
}

/** Buttons in a header's or section's actions are pills (`rounded-full`). */
const PILLS = "[&_[data-slot=button]]:rounded-full";

/** A titled block on a page, with an optional link or action on the right. */
export function Section({
  title,
  description,
  actions,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="m-0 font-display text-[19px] leading-tight font-semibold tracking-tight text-ink">
            {title}
          </h2>
          {description ? (
            <p className="m-0 mt-1 text-[14px] leading-relaxed text-ink-3">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className={cn("flex items-center gap-2", PILLS)}>{actions}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

const TONE = {
  neutral: "text-ink",
  good: "text-success-strong",
  warn: "text-warning-strong",
  bad: "text-danger-strong",
} as const;

/**
 * One number with what it means and where it is explained: the whole tile
 * is a link into the page that owns the number.
 */
export function StatTile({
  label,
  value,
  note,
  icon,
  to,
  tone = "neutral",
  info,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  icon?: IconDef;
  to?: string;
  tone?: keyof typeof TONE;
  /** A button beside the label that explains the figure (a tile that is not a link). */
  info?: React.ReactNode;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-ink-3">
        <span className="flex items-center gap-1.5">
          {icon ? <Icon icon={icon} size={14} /> : null}
          {label}
        </span>
        {info && !to ? info : null}
        {to ? (
          <Icon
            icon={ArrowRightIcon}
            size={14}
            // A hover hint: a phone has no hover, so it gives the label the room.
            className="hidden opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:block"
          />
        ) : null}
      </span>
      <FitNumber
        className={cn(
          "font-display leading-none font-semibold tracking-tight tabular-nums [--fit-max:26px] sm:[--fit-max:30px]",
          TONE[tone],
        )}
      >
        {value}
      </FitNumber>
      {note ? (
        <span className="text-[13px] leading-snug text-ink-3">{note}</span>
      ) : null}
    </>
  );
  const className =
    "group flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 outline-none sm:p-5";
  return to ? (
    // A tile you tap stands up on its lip and sinks when pressed (Depth).
    <Link
      to={to}
      prefetch="intent"
      className={cn(
        className,
        "raised transition-[background-color,transform] duration-150 ease-snap lip-paper hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={cn(className, "shadow-[0_3px_0_0_var(--color-paper-lip)]")}>
      {body}
    </div>
  );
}
