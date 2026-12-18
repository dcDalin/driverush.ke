/**
 * The console's map (thinkrush `site-map.ts`, much smaller): the side menu's
 * groups and pages. One list, so the menu, the top bar's title and the
 * overview's shortcuts never disagree.
 */
import {
  BookIcon,
  CarIcon,
  ChartIcon,
  FlameIcon,
  GiftIcon,
  GridIcon,
  type IconDef,
  ImageIcon,
  LearnerIcon,
  LiveIcon,
  PeopleIcon,
  SchoolIcon,
  StarIcon,
  WalletIcon,
} from "@workspace/ui/components/icons/icons";

export type ConsoleBadges = { banks: number };

export type ConsolePage = {
  id: string;
  label: string;
  to: string;
  icon: IconDef;
  /** One line for the overview and the menu's tooltip. */
  description: string;
  /** A count beside the item: what is waiting for someone. */
  badge?: keyof ConsoleBadges;
  suOnly?: boolean;
};

export type ConsoleGroup = { label: string | null; pages: ConsolePage[] };

export const CONSOLE_HOME = "/console";

export const CONSOLE_NAV: ConsoleGroup[] = [
  {
    label: null,
    pages: [
      {
        id: "overview",
        label: "Overview",
        to: CONSOLE_HOME,
        icon: GridIcon,
        description: "What needs you, and how DriveRush is doing.",
      },
    ],
  },
  {
    label: "Schools",
    pages: [
      {
        id: "schools",
        label: "Schools",
        to: "/console/schools",
        icon: SchoolIcon,
        description:
          "Every driving school: set-up, hand-over, liveries, sponsorship.",
      },
      {
        id: "liveries",
        label: "Liveries",
        to: "/console/liveries",
        icon: CarIcon,
        description:
          "Every school's cars on the board, live and draft, one vehicle or all of them.",
      },
      {
        id: "live",
        label: "Live classes",
        to: "/console/live",
        icon: LiveIcon,
        description:
          "Schools with live classes, their hours this week, and the su's settings.",
      },
    ],
  },
  {
    label: "Promotions",
    pages: [
      {
        id: "promos",
        label: "Promotions",
        to: "/console/promos",
        icon: ImageIcon,
        description:
          "Exclusive liveries (5 live at most) and paid ads: make, switch on and off, archive.",
      },
      {
        id: "advertisers",
        label: "Advertisers",
        to: "/console/promos/advertisers",
        icon: PeopleIcon,
        description: "Who pays for a promotion: schools and companies.",
      },
    ],
  },
  {
    label: "Learners",
    pages: [
      {
        id: "learners",
        label: "Learners",
        to: "/console/learners",
        icon: LearnerIcon,
        description:
          "Every learner, with or without a school: practice, passes, schools.",
      },
      {
        id: "free-passes",
        label: "Free passes",
        to: "/console/free-passes",
        icon: GiftIcon,
        description:
          "Months of the whole course, emailed to people trying DriveRush before they bring schools on.",
        suOnly: true,
      },
      {
        id: "insights",
        label: "Insights",
        to: "/console/insights",
        icon: StarIcon,
        description:
          "Active learners, growth, the course funnel, outcomes, retention, schools.",
      },
      {
        id: "growth",
        label: "Growth",
        to: "/console/growth",
        icon: FlameIcon,
        description:
          "How learners become paying ones: the funnel, offers, channels, money by month, schools.",
      },
    ],
  },
  {
    label: "Money",
    pages: [
      {
        id: "payments",
        label: "Payments",
        to: "/console/payments",
        icon: WalletIcon,
        description: "Every pass paid for, the month's totals, banks to check.",
        badge: "banks",
      },
      {
        id: "pricing",
        label: "Pricing",
        to: "/console/pricing",
        icon: WalletIcon,
        description:
          "DriveRush's pass prices, offers like the launch's KES 10 month, and the school pass's terms.",
        suOnly: true,
      },
      {
        id: "economics",
        label: "Unit economics",
        to: "/console/economics",
        icon: ChartIcon,
        description:
          "ARPA, churn, LTV, CAC and the ratios per kind of customer (learners, schools), where we bleed, personas and the spend behind them.",
        suOnly: true,
      },
      {
        id: "finance",
        label: "Finance",
        to: "/console/finance",
        icon: BookIcon,
        description:
          "The books: journal, accounts, statements, payouts and months, on accrual.",
      },
    ],
  },
  {
    label: "Team",
    pages: [
      {
        id: "staff",
        label: "Staff",
        to: "/console/staff",
        icon: PeopleIcon,
        description: "Who holds a DriveRush staff role.",
        suOnly: true,
      },
    ],
  },
];

/** The menu for this person: su-only pages leave with their empty groups. */
export function consoleNavFor(su: boolean): ConsoleGroup[] {
  return CONSOLE_NAV.map((group) => ({
    ...group,
    pages: group.pages.filter((page) => su || !page.suOnly),
  })).filter((group) => group.pages.length > 0);
}

/** The page a path belongs to: the longest `to` it starts with. */
export function consolePageAt(pathname: string): ConsolePage | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  let best: ConsolePage | null = null;
  for (const page of CONSOLE_NAV.flatMap((group) => group.pages)) {
    const under =
      page.to === CONSOLE_HOME
        ? path === CONSOLE_HOME
        : path === page.to || path.startsWith(`${page.to}/`);
    if (under && (!best || page.to.length > best.to.length)) best = page;
  }
  return best;
}
