/**
 * A school's audit trail in words (owner, 2026-11-30): each event as a short
 * sentence, and the choices of the Activity page's filter. Pure, for tests.
 * Text comes only from ids, names and fixed words, never from a client.
 */
import type { Database } from "~/database/types";

export type AuditAction = Database["public"]["Enums"]["school_audit_action"];
export type ActorRole = Database["public"]["Enums"]["audit_actor_role"];

type Detail = Record<string, unknown>;

export type EventForWords = {
  action: AuditAction;
  actor_role: ActorRole;
  actor_name: string | null;
  branch_name: string | null;
  student_email?: string | null;
  member_name?: string | null;
  detail: unknown;
};

const ROLE_WORD: Record<ActorRole, string> = {
  owner: "The owner",
  admin: "An admin",
  staff: "DriveRush",
  learner: "The learner",
  system: "DriveRush",
};

/** Who did it: their name for the school's own people, else a role. */
export function actorWords(
  e: Pick<EventForWords, "actor_role" | "actor_name">,
) {
  if (e.actor_role === "staff") return "DriveRush";
  return e.actor_name ?? ROLE_WORD[e.actor_role];
}

const str = (d: Detail, key: string) =>
  typeof d[key] === "string" ? (d[key] as string) : null;

/**
 * What happened, without the actor: "added amina@x.test to Westlands".
 * `branchName` turns a branch id in the detail (a move) into its name.
 */
export function eventWords(
  e: EventForWords,
  branchName: (id: string) => string | undefined = () => undefined,
): string {
  const d = (
    e.detail && typeof e.detail === "object" ? e.detail : {}
  ) as Detail;
  const who = e.student_email ?? "a student";
  const where = e.branch_name ? ` to ${e.branch_name}` : "";
  const at = e.branch_name ? ` in ${e.branch_name}` : "";
  const member = e.member_name ?? "an admin";
  switch (e.action) {
    case "student_invited":
      return `added ${who}${where}${d.bulk ? " (with a class)" : ""}`;
    case "invite_resent":
      return `emailed ${who} their invite again`;
    case "invite_withdrawn":
      return `withdrew ${who}'s invite`;
    case "student_moved": {
      const from = str(d, "from_branch_id");
      const to = str(d, "to_branch_id");
      const fromName = from ? branchName(from) : undefined;
      const toName = (to ? branchName(to) : undefined) ?? e.branch_name;
      return `moved ${who}${fromName ? ` from ${fromName}` : ""}${toName ? ` to ${toName}` : ""}`;
    }
    case "student_released":
      return `released ${who}`;
    case "student_enrolled":
      return `enrolled ${who} as the school's own student`;
    case "learner_joined":
      return str(d, "source") === "school_code"
        ? `${who} joined on their own and paid${at}${feeWords(d)}`
        : `${who} paid and joined${at}`;
    case "pass_renewed":
      return `${who} renewed their pass${feeWords(d)}`;
    case "learner_left":
      return `${who} left the school`;
    case "learner_rejoined":
      return `${who} rejoined${at}`;
    case "admin_invited":
      return `invited ${member} to the team`;
    case "admin_invite_withdrawn":
      return `withdrew ${member}'s invite to the team`;
    case "admin_joined":
      return `${member} accepted and joined the team`;
    case "admin_declined":
      return `${member} said no to joining the team`;
    case "admin_branches_changed":
      return `changed ${member}'s branch`;
    case "admin_removed":
      return `removed ${member} from the team`;
    case "admin_left":
      return `${member} left the team`;
    case "owner_changed":
      return "handed the school to a new owner";
    case "branch_created":
      return `opened the branch${e.branch_name ? ` ${e.branch_name}` : ""}`;
    case "branch_updated":
      if (d.details) return `changed ${e.branch_name ?? "a branch"}'s details`;
      if (d.is_active === false) return `closed ${e.branch_name ?? "a branch"}`;
      return `changed ${e.branch_name ?? "a branch"}`;
    case "profile_updated":
      return "changed the school's profile";
    case "logo_changed":
      return "changed the school's logo";
    case "price_changed":
      return typeof d.price_kes === "number"
        ? `set the pass price to KES ${d.price_kes.toLocaleString("en-KE")}`
        : "changed the pass price";
    case "bank_sent":
      return "sent a bank for DriveRush to check";
    case "bank_withdrawn":
      return "withdrew the bank waiting for DriveRush's check";
    case "bank_reviewed":
      return d.approved
        ? "approved the school's bank"
        : "did not approve the bank";
    case "deal_set":
      return typeof d.percent === "number"
        ? `set DriveRush's cut to ${d.percent}% of each pass`
        : "set a new deal";
    case "deal_acknowledged":
      return "accepted the deal with DriveRush";
    // An early bank change DriveRush allowed (owner, 2026-12-19).
    case "bank_change_allowed":
      return str(d, "note")
        ? `allowed an early bank change: ${str(d, "note")}`
        : "allowed an early bank change";
    // Live classes (owner, 2026-12-18): their points on top of the deal.
    case "live_set":
      return d.on
        ? typeof d.live_percent === "number"
          ? `switched live classes on (${d.live_percent}% more of each pass)`
          : "switched live classes on"
        : "switched live classes off";
    case "livery_published":
      return "put the school's cars on the board";
    case "school_status_changed":
      return str(d, "status") === "active"
        ? "opened the school"
        : `set the school ${str(d, "status") ?? "aside"}`;
  }
}

/**
 * A learner who joined by themselves paid DriveRush a self-enrolment fee on
 * top (owner, 2026-12-05): said in the school's history.
 */
function feeWords(d: Detail): string {
  const fee = d.self_enrol_fee_kes;
  return typeof fee === "number" && fee > 0
    ? ` (plus a KES ${fee.toLocaleString("en-KE")} self-enrolment fee to DriveRush)`
    : "";
}

/** The Activity page's filter: what kind of thing happened. */
export const ACTIVITY_FILTERS: { value: AuditAction | "all"; label: string }[] =
  [
    { value: "all", label: "Everything" },
    { value: "student_invited", label: "Students added" },
    { value: "learner_joined", label: "Learners who joined" },
    { value: "pass_renewed", label: "Passes renewed" },
    { value: "student_moved", label: "Students moved" },
    { value: "student_released", label: "Students released" },
    { value: "student_enrolled", label: "Self-joined learners enrolled" },
    { value: "invite_withdrawn", label: "Invites withdrawn" },
    { value: "invite_resent", label: "Invites emailed again" },
    { value: "learner_left", label: "Learners who left" },
    { value: "admin_invited", label: "Admins invited" },
    { value: "admin_joined", label: "Admins who joined" },
    { value: "admin_removed", label: "Admins removed" },
    { value: "branch_created", label: "Branches opened" },
    { value: "branch_updated", label: "Branches changed" },
    { value: "price_changed", label: "Price changes" },
    { value: "bank_sent", label: "Bank sent" },
    { value: "bank_change_allowed", label: "Early bank changes allowed" },
    { value: "deal_set", label: "Deals with DriveRush" },
    { value: "live_set", label: "Live classes" },
  ];

/**
 * How a learner came to the school, in a few words; a learner who joined by
 * themselves and was enrolled by the school since says by whom.
 */
export function joinedWords(
  source: Database["public"]["Enums"]["enrolment_source"],
  addedBy: string | null,
  enrolledBy?: string | null,
): string {
  if (source === "school_code")
    return enrolledBy
      ? `Joined by themselves, then enrolled by ${enrolledBy}`
      : "Joined by themselves on DriveRush";
  const by = addedBy ? ` by ${addedBy}` : "";
  return source === "bulk" ? `Invited with a class${by}` : `Invited${by}`;
}

/**
 * How many events the first page of a school's whole trail will hold, at
 * least (owner, 2026-12-05: the waiting list holds that many rows): every
 * student was invited (one event) and, once they paid, joined (another);
 * one who joined by themselves has only the join. At most a page (25).
 * Null when it cannot be told: a filter, a later page, or an admin's own
 * trail.
 */
export function expectedActivity(
  students: { status: string; selfJoined: boolean }[],
  p: {
    what: string | null;
    branch: string | null;
    who: string | null;
    page: number;
  },
  pageSize: number,
): number | null {
  if (p.what || p.branch || p.who || p.page > 1) return null;
  const floor = students.reduce(
    (n, s) => n + (s.status === "pending" || s.selfJoined ? 1 : 2),
    0,
  );
  return Math.min(pageSize, floor);
}
