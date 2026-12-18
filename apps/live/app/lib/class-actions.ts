/**
 * What a class offers this person now: the card's one button on My
 * classes, and why a room is closed to them (with what they can do).
 */
import {
  canEnter,
  classState,
  HOSTS_EARLY,
  isStaff,
  LEARNERS_EARLY,
  type LiveClass,
  whenLabel,
} from "./classes";

/** What the card's one button does, and says. */
export function classAction(
  liveClass: LiveClass,
  now: Date,
  mainOrigin: string,
):
  | { kind: "link"; to: string; label: string; external?: boolean }
  | { kind: "wait"; label: string } {
  const state = classState(liveClass, now);
  if (state === "ended") {
    return liveClass.recording
      ? { kind: "link", to: `/c/${liveClass.id}/replay`, label: "Watch again" }
      : { kind: "wait", label: "Not recorded" };
  }
  if (liveClass.refusal === "pass_ended") {
    return {
      kind: "link",
      to: `${mainOrigin}/pass`,
      label: "Renew your pass",
      external: true,
    };
  }
  if (liveClass.refusal === "not_invited") {
    return { kind: "wait", label: "Not invited" };
  }
  if (canEnter(liveClass, now)) {
    return {
      kind: "link",
      to: `/c/${liveClass.id}`,
      label: isStaff(liveClass.role) ? "Open the room" : "Join",
    };
  }
  const early = isStaff(liveClass.role) ? HOSTS_EARLY : LEARNERS_EARLY;
  return { kind: "wait", label: `Opens ${early} min before` };
}

/** Why the room is not open to this person now, and what they can do. */
export function closedReason(liveClass: LiveClass, now: Date) {
  if (liveClass.refusal === "pass_ended") {
    return {
      title: "Your pass has ended",
      text: `${liveClass.school}'s live classes are for learners with a running pass. Renew it to join.`,
      action: "renew" as const,
    };
  }
  if (liveClass.refusal === "not_invited") {
    return {
      title: "This class is for other learners",
      text: "Your school invited another group to it. Ask them about the next one.",
      action: "back" as const,
    };
  }
  const state = classState(liveClass, now);
  if (state === "ended") {
    return {
      title: "This class has ended",
      text: liveClass.recording
        ? "It was recorded: watch it again on the board."
        : "It was not recorded.",
      action: liveClass.recording ? ("replay" as const) : ("back" as const),
    };
  }
  if (state === "upcoming") {
    const early = isStaff(liveClass.role) ? HOSTS_EARLY : LEARNERS_EARLY;
    return {
      title: `${whenLabel(liveClass, now)}`,
      text: `The room opens ${early} minutes before the class starts. Come back then.`,
      action: "back" as const,
    };
  }
  return null;
}
