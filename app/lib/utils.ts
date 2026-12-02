import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Tailwind's class merge, taught the house's own names, so a later class
 * wins over an earlier one of the same kind: the `soft` and `edge`
 * corners (`rounded-full` on a button beats its `rounded-soft`), and the
 * depth utilities (`lip-*` colours and sizes, `app.css`).
 */
const twMerge = extendTailwindMerge<"lip-color" | "lip-size">({
  extend: {
    theme: { radius: ["soft", "edge"] },
    classGroups: {
      "lip-color": [
        {
          lip: [
            "rush",
            "ink",
            "green",
            "amber",
            "gold",
            "paper",
            "game",
            "tile",
            "tile-picked",
            "tile-right",
            "tile-wrong",
          ],
        },
      ],
      "lip-size": [{ lip: ["sm", "lg"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
