/**
 * A school dashboard's map: the side menu's groups and pages for one school
 * and one person. Everyone who runs the school gets students, passes,
 * activity, the team and the branches (an admin reads the last two; owner,
 * 2026-11-30), the school's cars on the board (owner, 2026-12-16) and its
 * live classes (owner, 2026-12-18; the owner switches them); the
 * owner also gets the profile, the money and the agreement
 * with DriveRush (owner, 2026-12-03).
 */
import {
  BookIcon,
  CalendarIcon,
  CarIcon,
  FolderIcon,
  GridIcon,
  HistoryIcon,
  LearnerIcon,
  LiveIcon,
  MailIcon,
  PeopleIcon,
  PinIcon,
  SchoolIcon,
  TrafficLightIcon,
  WalletIcon,
} from "@workspace/ui/components/icons/icons";

import type { DashGroup } from "~/components/console/shell";

export const schoolPath = (schoolId: string, page = "") =>
  `/school/${schoolId}${page ? `/${page}` : ""}`;

export function schoolNav(
  schoolId: string,
  {
    canManage,
    bankNeeded,
    dealToRead = false,
  }: {
    canManage: boolean;
    /** No bank yet: learners cannot pay. */ bankNeeded: boolean;
    /** The owner has not said they read the deal in force. */
    dealToRead?: boolean;
  },
): DashGroup[] {
  const groups: DashGroup[] = [
    {
      label: null,
      pages: [
        {
          id: "overview",
          label: "Overview",
          to: schoolPath(schoolId),
          icon: GridIcon,
          description: "What needs you, and how your school is doing.",
        },
      ],
    },
    {
      label: "Learners",
      pages: [
        {
          id: "students",
          label: "Students",
          to: schoolPath(schoolId, "students"),
          icon: LearnerIcon,
          description: "Everyone you have added, their progress and pass.",
        },
        {
          id: "theory",
          label: "Theory",
          to: schoolPath(schoolId, "theory"),
          icon: TrafficLightIcon,
          description:
            "Each theory lesson across your students: scores, goes, the hardest steps.",
        },
        // Classes taught live, paid for out of each pass (owner, 2026-12-18).
        {
          id: "live",
          label: "Live classes",
          to: schoolPath(schoolId, "live"),
          icon: LiveIcon,
          description: canManage
            ? "Classes your students join live each week: switch them on or off, and your hours."
            : "Classes your students join live each week, and your hours.",
        },
        // A month of the school to print or keep (owner, 2026-12-03).
        {
          id: "reports",
          label: "Reports",
          to: schoolPath(schoolId, "reports"),
          icon: CalendarIcon,
          description: canManage
            ? "A month of your school: students, practice, branches and money."
            : "A month of your school: students, practice and branches.",
        },
        {
          id: "invites",
          label: "Invites",
          to: schoolPath(schoolId, "invites"),
          icon: MailIcon,
          description: "Every invite sent, and where each stands.",
        },
        {
          id: "activity",
          label: "Activity",
          to: schoolPath(schoolId, "activity"),
          icon: HistoryIcon,
          description: canManage
            ? "Who did what in the school."
            : "What you have done in the school.",
        },
      ],
    },
    {
      label: "Money",
      pages: [
        {
          id: "passes",
          label: "Passes",
          to: schoolPath(schoolId, "passes"),
          icon: WalletIcon,
          description: "Your code and link, your price, your bank, earnings.",
          badge: bankNeeded ? 1 : 0,
        },
        // The owner's statement: every shilling in and out (owner only).
        ...(canManage
          ? [
              {
                id: "money",
                label: "Money",
                to: schoolPath(schoolId, "money"),
                icon: BookIcon,
                description:
                  "Your statement: each pass sold, the fees, what reached your bank.",
              },
            ]
          : []),
      ],
    },
  ];
  // Admins read the team and the branches; only the owner changes them, and
  // only the owner has the profile (owner, 2026-11-30).
  groups.push({
    label: "School",
    pages: [
      // Their cars on the board, in their livery (owner, 2026-12-16).
      {
        id: "cars",
        label: "Your cars",
        to: schoolPath(schoolId, "cars"),
        icon: CarIcon,
        description:
          "Every car your learners drive on the board, in your livery.",
      },
      {
        id: "team",
        label: "Team",
        to: schoolPath(schoolId, "team"),
        icon: PeopleIcon,
        description: canManage
          ? "The owner and admins, and each admin's branches."
          : "Who runs the school, and each admin's branch.",
      },
      {
        id: "branches",
        label: "Branches",
        to: schoolPath(schoolId, "branches"),
        icon: PinIcon,
        description: canManage ? "Add, rename, close." : "Every branch.",
      },
      ...(canManage
        ? [
            {
              id: "profile",
              label: "Profile",
              to: schoolPath(schoolId, "profile"),
              icon: SchoolIcon,
              description:
                "What learners read about you, logos, branch details.",
            },
            // The school's deal with DriveRush (owner, 2026-12-03); admins
            // reach it from the Passes page.
            {
              id: "agreement",
              label: "Agreement",
              to: schoolPath(schoolId, "agreement"),
              icon: FolderIcon,
              description:
                "Your deal with DriveRush: what it keeps of each pass, for how long.",
              badge: dealToRead ? 1 : 0,
            },
          ]
        : []),
    ],
  });
  return groups;
}
