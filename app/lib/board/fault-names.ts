/**
 * Short names for the board's road rules, for lists of mistakes on the
 * dashboards ("Mistakes by road rule"). The learner's own messages are in
 * `board-rules.ts`; these name the habit, not the moment.
 */
const FAULT_NAMES: Readonly<Record<string, string>> = {
  kerb: "Hitting the kerb",
  central_reserve: "Hitting the central reserve",
  island: "Hitting the island",
  solid_line: "Crossing a continuous line",
  roundabout_lane_change: "Changing lanes on the roundabout",
  roundabout_stop: "Stopping on the roundabout",
  wrong_exit: "Wrong lane for the exit",
  wrong_destination: "Not the turn asked for",
  wrong_way: "Going the wrong way",
  centre_line: "Crossing the centre line",
  full_circle: "Going all the way round",
  missed_exit: "Missing the exit",
  wrong_option: "Wrong lane option",
  collision: "Hitting another car",
  past_end: "Driving past the finish",
  off_route: "Leaving the route",
  wrong_lane: "Wrong lane for the turn",
  stop_line: "Not stopping at the stop line",
  exit_lane: "Wrong lane leaving the roundabout",
  u_turn_lane: "Wrong lane to turn back",
  crossing_stop: "Stopping on a crossing",
  kerb_stop: "Stopping by a yellow kerb",
  board_edge: "Driving off the board",
  bay_line: "Not straight in the bay",
  longer_way: "Taking a longer way",
};

/** The rule's name, or its id made readable for a rule added later. */
export function faultName(rule: string): string {
  const name = FAULT_NAMES[rule];
  if (name) return name;
  const words = rule.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
