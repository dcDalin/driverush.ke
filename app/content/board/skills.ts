/**
 * The skills the board course's lessons teach (owner, 2026-12-04): small,
 * testable pieces a scored block names (`skills="board-lanes"`), so review
 * brings weak ones back and a school sees which parts of the board a class
 * finds hard. As theory's (`content/theory/skills.ts`): an id is what its
 * strength is saved under, never changed once shipped. They start
 * `board-` so they never meet a theory skill's id.
 */
export type BoardSkill = { id: string; title: string };

export const BOARD_SKILLS: readonly BoardSkill[] = [
  {
    id: "board-features",
    title: "Name the board's roads, the roundabout and its island",
  },
  {
    id: "board-lines",
    title: "Continuous and broken lines, and what each allows",
  },
  {
    id: "board-lanes",
    title: "How the lanes are numbered, and keeping left round the island",
  },
  {
    id: "board-angles",
    title: "The angle the examiner names for each way out",
  },
  {
    id: "board-ways",
    title: "Which way through the roundabout reaches the road asked for",
  },
  {
    id: "board-routes",
    title: "Planning a route from the start to the green box",
  },
];

export function boardSkillById(id: string): BoardSkill | undefined {
  return BOARD_SKILLS.find((s) => s.id === id);
}
