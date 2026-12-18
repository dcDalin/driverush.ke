/**
 * Which rules of the road the board judges (owner, 2026-12-19). Every rule is
 * on for a graded task: a pass means the rules were kept. Free drive and a
 * live class may switch groups of them off, so an instructor can show a
 * mistake without the drive ending, or let a learner just find their way
 * round the board first. Pure: the web app's board and the live class read
 * the same groups, and the referees drop a fault whose group is off
 * (`judged`, `withRules`).
 */
import type { FaultId } from "./referee";

/** The groups a switch turns on or off, in the order a settings list shows. */
export const RULE_GROUPS = [
  "lanes",
  "direction",
  "stopLines",
  "kerbs",
  "standing",
  "collisions",
] as const;
export type RuleGroup = (typeof RULE_GROUPS)[number];

/** On or off for each group. */
export type RuleSet = Readonly<Record<RuleGroup, boolean>>;

export const ALL_RULES: RuleSet = {
  lanes: true,
  direction: true,
  stopLines: true,
  kerbs: true,
  standing: true,
  collisions: true,
};

export const NO_RULES: RuleSet = {
  lanes: false,
  direction: false,
  stopLines: false,
  kerbs: false,
  standing: false,
  collisions: false,
};

/** What each group is, for a settings list. */
export const RULE_WORDS: Record<RuleGroup, { title: string; hint: string }> = {
  lanes: {
    title: "Lanes and lines",
    hint: "Continuous lines, roundabout lanes and options, leaving and turning back in the right lane",
  },
  direction: {
    title: "Keep left",
    hint: "Driving against the traffic",
  },
  stopLines: { title: "Stop lines", hint: "Stopping at a stop line" },
  kerbs: {
    title: "Kerbs",
    hint: "Bumping a kerb, the reserve, the island or a bay line",
  },
  standing: {
    title: "No standing",
    hint: "Standing on the roundabout, a crossing or by a yellow kerb",
  },
  collisions: { title: "Other cars", hint: "Hitting a car on the board" },
};

/**
 * The group each rule of the road is in. Faults about the task itself (the
 * wrong box, off the route, a longer way) and the frame of the board are in
 * none: a switch never turns the task off.
 */
const GROUP_OF: Partial<Record<FaultId, RuleGroup>> = {
  solid_line: "lanes",
  centre_line: "lanes",
  roundabout_lane_change: "lanes",
  exit_lane: "lanes",
  u_turn_lane: "lanes",
  wrong_lane: "lanes",
  wrong_option: "lanes",
  wrong_exit: "lanes",
  missed_exit: "lanes",
  full_circle: "lanes",
  wrong_way: "direction",
  stop_line: "stopLines",
  kerb: "kerbs",
  central_reserve: "kerbs",
  island: "kerbs",
  bay_line: "kerbs",
  roundabout_stop: "standing",
  crossing_stop: "standing",
  kerb_stop: "standing",
  collision: "collisions",
};

export function groupOf(id: FaultId): RuleGroup | null {
  return GROUP_OF[id] ?? null;
}

/** Whether the board says this fault with these rules. */
export function judged(rules: RuleSet, id: FaultId): boolean {
  const group = groupOf(id);
  return group == null || rules[group];
}

export const allOn = (rules: RuleSet) => RULE_GROUPS.every((g) => rules[g]);
export const allOff = (rules: RuleSet) => RULE_GROUPS.every((g) => !rules[g]);

/**
 * A referee's answer with the faults of switched-off groups taken out. A
 * fault that held the car (driving against the traffic) no longer holds it.
 */
export function withRules<
  R extends {
    small: { id: FaultId }[];
    fault?: { id: FaultId };
    deviation?: { id: FaultId };
    held?: boolean;
  },
>(result: R, rules: RuleSet): R {
  if (allOn(rules)) return result;
  result.small = result.small.filter((one) => judged(rules, one.id));
  if (result.fault && !judged(rules, result.fault.id)) {
    delete result.fault;
    if ("held" in result) result.held = false;
  }
  if (result.deviation && !judged(rules, result.deviation.id)) {
    delete result.deviation;
  }
  return result;
}

/**
 * The rules in a few words, for a badge on the board: every rule, none, or
 * the groups switched off.
 */
export function rulesSaid(rules: RuleSet): string {
  if (allOn(rules)) return "Every rule on";
  if (allOff(rules)) return "Rules off";
  const off = RULE_GROUPS.filter((g) => !rules[g]).map(
    (g) => RULE_WORDS[g].title,
  );
  return `Off: ${off.join(", ")}`;
}

/** Rules from anything stored or sent: unknown groups dropped, missing ones on. */
export function rulesFrom(value: unknown): RuleSet {
  const out: Record<RuleGroup, boolean> = { ...ALL_RULES };
  if (value && typeof value === "object") {
    for (const group of RULE_GROUPS) {
      const on = (value as Record<string, unknown>)[group];
      if (typeof on === "boolean") out[group] = on;
    }
  }
  return out;
}
