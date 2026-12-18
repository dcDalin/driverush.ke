/**
 * The room's people, hands, queue and chat as the screens hold them.
 * Sample people until the class's Durable Object is built
 * (docs/live/realtime-protocol.md); every change here stays on this screen.
 */

export type Person = {
  id: string;
  name: string;
  hand: boolean;
  asksToDrive: boolean;
};

export type ChatLine = {
  id: string;
  from: string;
  text: string;
  mine: boolean;
};

const NAMES = [
  "Wanjiru K.",
  "Otieno M.",
  "Achieng O.",
  "Kiprop J.",
  "Amina H.",
  "Mutua P.",
  "Njeri W.",
  "Hassan A.",
  "Chebet L.",
  "Kamau D.",
];

export function samplePeople(): Person[] {
  return NAMES.map((name, i) => ({
    id: `p${i}`,
    name,
    hand: i === 0 || i === 3,
    asksToDrive: i === 2,
  }));
}

export function sampleChat(): ChatLine[] {
  return [
    { id: "c1", from: "Otieno M.", text: "Good evening!", mine: false },
    {
      id: "c2",
      from: "Achieng O.",
      text: "Who goes first at the roundabout?",
      mine: false,
    },
  ];
}

/** A chat line: trimmed, at most 280 letters, never empty. */
export function chatText(raw: string): string | null {
  const text = raw.replace(/\s+/g, " ").trim().slice(0, 280);
  return text.length > 0 ? text : null;
}

export function toggleHand(people: Person[], id: string): Person[] {
  return people.map((p) => (p.id === id ? { ...p, hand: !p.hand } : p));
}

/** Lowering every hand, as the host's "Lower all" does. */
export function lowerAll(people: Person[]): Person[] {
  return people.map((p) => ({ ...p, hand: false }));
}

/** The one person driving: the host gives the wheel, the ask is answered. */
export function giveWheel(people: Person[], id: string) {
  return {
    people: people.map((p) => (p.id === id ? { ...p, asksToDrive: false } : p)),
    driver: id,
  };
}
