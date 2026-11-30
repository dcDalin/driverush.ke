/**
 * The words of DriveRush's own emails, as plain functions (no sending here),
 * so they can be tested and read in one place. Each gives a subject, a text
 * body and the HTML of a React Email component (`supabase/functions/_shared/emails/notice.tsx`,
 * the house frame and one button). Links use the site the action ran on, so
 * local emails open the local app. Server only.
 */
import { createElement } from "react";

import { NoticeEmail } from "~emails/notice.tsx";
import { renderEmail } from "~emails/render.ts";

import type { Email } from "./send.server";

type Message = Omit<Email, "to">;

const FOR_YOU =
  "You get this because a driving school or DriveRush added your email to DriveRush.";

function message({
  subject,
  heading = subject,
  lines,
  button,
  footer = FOR_YOU,
}: {
  subject: string;
  /** The big line in the email; the subject when left out. */
  heading?: string;
  lines: string[];
  button: { label: string; href: string };
  footer?: string;
}): Message {
  const text = [
    heading,
    "",
    ...lines,
    "",
    `${button.label}: ${button.href}`,
    "",
    "DriveRush",
    footer,
  ].join("\n");
  // The logo and footer link come from the same site as the button.
  let origin = "https://driverush.ke";
  try {
    origin = new URL(button.href).origin;
  } catch {
    // A relative link (tests): the public site.
  }
  const html = renderEmail(
    createElement(NoticeEmail, { heading, lines, button, origin, footer }),
  );
  return { subject, text, html };
}

/** Handed a school (or made its new owner). */
export function ownerEmail({
  school,
  result,
  origin,
  done = [],
  left = [],
}: {
  school: string;
  result: "added" | "invited";
  origin: string;
  /** What DriveRush set up before handing it over ("your logo", "3 branches"). */
  done?: string[];
  /** What is left for the owner ("your bank", "your students"). */
  left?: string[];
}): Message {
  const list = (items: string[]) =>
    items.length < 2
      ? (items[0] ?? "")
      : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
  return message({
    subject: `You now run ${school} on DriveRush`,
    heading: `${school} is yours`,
    lines: [
      `DriveRush has made you the owner of ${school}.`,
      ...(done.length
        ? [
            `We have already set up ${list(done)} for you. Check them, and change anything that is not right.`,
          ]
        : []),
      left.length
        ? `Left for you: ${list(left)}. Your school's dashboard walks you through each one.`
        : "From your school's dashboard you add branches and admins, add your students, set your pass price and see what you earn.",
      result === "invited"
        ? "Sign in with this email address, with Google or by creating an account, and the school is yours."
        : "Sign in with this email address to open it.",
    ],
    button: { label: "Open your school", href: `${origin}/school` },
  });
}

/** Added as a branch admin. */
export function adminEmail({
  school,
  branches,
  result,
  origin,
}: {
  school: string;
  branches: string[];
  result: "added" | "invited";
  origin: string;
}): Message {
  const where = branches.length ? ` for ${branches.join(", ")}` : "";
  return message({
    subject: `You are an admin of ${school} on DriveRush`,
    heading: `Welcome to ${school}`,
    lines: [
      `${school} added you as an admin${where}.`,
      "You can add students in any of its branches and follow their progress on the Model Town Board course.",
      result === "invited"
        ? "Sign in with this email address, with Google or by creating an account, to start."
        : "Sign in with this email address to open the school's dashboard.",
    ],
    button: { label: "Open the dashboard", href: `${origin}/school` },
  });
}

/**
 * Added as a student. Always an invite (owner, 2026-11-28/30): the learner
 * joins by getting their pass through the school, so the school sees their
 * progress only after they pay. The words are the same whether or not the
 * email has an account.
 */
export function studentEmail({
  school,
  branch,
  linkId,
  origin,
}: {
  school: string;
  branch: string | null;
  linkId: string;
  origin: string;
}): Message {
  const at = branch ? ` (${branch})` : "";
  return message({
    subject: `${school} added you on DriveRush`,
    heading: `Join ${school} on DriveRush`,
    lines: [
      `${school}${at} added you as a student on DriveRush, the Model Town Board course.`,
      `Sign in with this email address (or sign up with it, with Google or a password), then get your pass through ${school} by M-Pesa or card. Once you pay, the whole course opens, the board wears ${school}'s cars and your school sees your progress.`,
      "Already have a pass? You keep it. The new one has its own progress, and you choose which one to play.",
    ],
    button: {
      label: `Join ${school}`,
      href: `${origin}/pass?invite=${linkId}`,
    },
  });
}

/** An admin's place at a school was taken away by its owner. */
export function adminRemovedEmail({
  school,
  origin,
}: {
  school: string;
  origin: string;
}): Message {
  return message({
    subject: `You are no longer an admin of ${school}`,
    lines: [
      `${school}'s owner removed you as an admin on DriveRush.`,
      "You no longer see its students. If this is a mistake, ask the school's owner to add you again.",
    ],
    button: { label: "Open DriveRush", href: `${origin}/` },
  });
}

/** A learner's month with a school was ended by the school. */
export function studentReleasedEmail({
  school,
  origin,
}: {
  school: string;
  origin: string;
}): Message {
  return message({
    subject: `${school} removed you from its students on DriveRush`,
    lines: [
      `${school} no longer sees your progress on DriveRush.`,
      "Your progress is still yours, and the pass you paid for goes on until it ends.",
    ],
    button: { label: "Keep practising", href: `${origin}/model-town-board` },
  });
}

/** An invite the person was emailed was withdrawn before they took it up. */
export function inviteWithdrawnEmail({
  school,
  origin,
}: {
  school: string;
  origin: string;
}): Message {
  return message({
    subject: `${school} withdrew its DriveRush invite`,
    lines: [
      `${school} withdrew the invite it sent you on DriveRush. There is nothing to do.`,
    ],
    button: { label: "Open DriveRush", href: `${origin}/` },
  });
}

/** The owner's bank was approved or turned down. */
export function bankDecisionEmail({
  school,
  approved,
  bank,
  note,
  origin,
}: {
  school: string;
  approved: boolean;
  bank: string;
  note: string | null;
  origin: string;
}): Message {
  return approved
    ? message({
        subject: `${school} can take payments now`,
        lines: [
          `DriveRush approved ${bank} for ${school}.`,
          "Learners who pay through your code now pay you: Paystack sends your share to this bank two working days after each payment.",
        ],
        button: { label: "Share your code", href: `${origin}/school` },
      })
    : message({
        subject: `${school}: we could not approve that bank`,
        lines: [
          `DriveRush did not approve ${bank} for ${school}.`,
          note ?? "Check the details and send them again.",
        ],
        button: { label: "Check your bank details", href: `${origin}/school` },
      });
}

/** To DriveRush: an owner sent bank details to check. */
export function bankRequestedEmail({
  school,
  bank,
  accountName,
  origin,
}: {
  school: string;
  bank: string;
  accountName: string;
  origin: string;
}): Message {
  return message({
    subject: `Bank to check: ${school}`,
    footer: "You get this as DriveRush staff (STAFF_ALERT_EMAIL).",
    lines: [
      `${school} sent ${bank} in the name of ${accountName}.`,
      "Call the school, check it against their bank letter, then approve or turn it down in the console.",
    ],
    button: { label: "Open the console", href: `${origin}/console` },
  });
}
