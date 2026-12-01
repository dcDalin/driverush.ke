/**
 * The skills the theory course teaches: small, testable pieces of knowledge
 * a scored block names (`skills="stop-sign give-way-sign"`). Each learner
 * has a strength per skill (a review box, as the sign trainers have per
 * sign), which brings weak ones back in review and tells a school which
 * parts of the theory a class finds hard.
 *
 * A skill's id is what its strength is saved under: never change one once
 * shipped (retire it instead, by removing it; the catalog keeps it).
 * `npm run lessons:check` fails on a block naming an unknown skill, and on a
 * scored block naming none.
 */
export type TheorySkill = {
  id: string;
  title: string;
  /** The chapter that teaches it (`course.ts`). */
  chapter: string;
};

export const THEORY_SKILLS: readonly TheorySkill[] = [
  // Chapter 1: Reading the road
  {
    id: "stop-sign",
    title: "What STOP asks of you",
    chapter: "reading-the-road",
  },
  {
    id: "give-way-sign",
    title: "What GIVE WAY asks of you",
    chapter: "reading-the-road",
  },
  {
    id: "look-right-left-right",
    title: "Looking right, left, right",
    chapter: "reading-the-road",
  },
  {
    id: "safe-gap",
    title: "Pulling out into a safe gap",
    chapter: "reading-the-road",
  },
  {
    id: "traffic-lights",
    title: "What each traffic light means",
    chapter: "reading-the-road",
  },
  {
    id: "light-sequence",
    title: "The order the lights change in",
    chapter: "reading-the-road",
  },
  {
    id: "amber-light",
    title: "What to do when the light turns amber",
    chapter: "reading-the-road",
  },
  {
    id: "dead-lights",
    title: "When the traffic lights are not working",
    chapter: "reading-the-road",
  },
  {
    id: "keep-left",
    title: "Keeping left unless overtaking",
    chapter: "reading-the-road",
  },
  {
    id: "centre-line",
    title: "The yellow line down the middle",
    chapter: "reading-the-road",
  },
  {
    id: "lane-lines",
    title: "The white lines between lanes",
    chapter: "reading-the-road",
  },
  {
    id: "safe-overtake",
    title: "Overtaking only when the line and the road allow",
    chapter: "reading-the-road",
  },
  {
    id: "yellow-kerb",
    title: "What a yellow kerb forbids",
    chapter: "reading-the-road",
  },
  {
    id: "pedestrian-crossing",
    title: "Stopping for people at a crossing",
    chapter: "reading-the-road",
  },
  // Chapter 6: Speed and space
  {
    id: "stopping-distance",
    title: "Stopping distance is thinking plus braking",
    chapter: "speed-and-space",
  },
  {
    id: "thinking-distance",
    title: "What makes thinking distance longer",
    chapter: "speed-and-space",
  },
  {
    id: "braking-distance",
    title: "What makes braking distance longer",
    chapter: "speed-and-space",
  },
  {
    id: "speed-and-pedestrians",
    title: "Speed and people on foot",
    chapter: "speed-and-space",
  },
  {
    id: "four-second-rule",
    title: "Keeping a four-second gap",
    chapter: "speed-and-space",
  },
  {
    id: "gap-in-rain-and-fog",
    title: "Four seconds as the least in rain or fog",
    chapter: "speed-and-space",
  },
];

const BY_ID = new Map(THEORY_SKILLS.map((s) => [s.id, s]));

export function skillById(id: string): TheorySkill | undefined {
  return BY_ID.get(id);
}
