/**
 * Each theory lesson's icon on the course page (path and columns): it says
 * what the lesson is about, so no two lessons share one (owner 2026-12-03).
 * Drawn in the house set's style (`~/components/brand/icons`): a 24 grid,
 * a rounded line `s`, a faint fill `b`, a solid `f`.
 *
 * Keyed by lesson id and typed against the course, so a new lesson does not
 * build until it has its icon.
 */
import {
  BookIcon,
  CalendarIcon,
  type IconDef,
  LearnerIcon,
  WarningIcon,
} from "~/components/brand/icons";
import type { THEORY_COURSE } from "~/content/theory/course";

type LessonId =
  (typeof THEORY_COURSE)["chapters"][number]["lessons"][number]["id"];

/** A circle as one path. */
function circle(x: number, y: number, r: number) {
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
}

/** A car seen from above, nose up, its windscreen and rear window. */
function carTop(x: number, y: number, w: number, h: number) {
  const r = Math.min(w, h) * 0.28;
  return (
    `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z` +
    `M${x + w * 0.2} ${y + h * 0.3}h${w * 0.6}M${x + w * 0.2} ${y + h * 0.78}h${w * 0.6}`
  );
}

/** A traffic light's housing and lamps. */
const lightHousing = `M7 2.5h10v19H7z${circle(12, 7, 1.8)}${circle(12, 12, 1.8)}${circle(12, 17, 1.8)}`;

/** A van side on, facing right, wheels on y 18. */
const van = `M2.5 18v-6l2-3.5h10.5l3.5 4.5V18z${circle(6.5, 18.3, 1.8)}${circle(14.5, 18.3, 1.8)}`;
const vanBody = "M2.5 18v-6l2-3.5h10.5l3.5 4.5V18z";

export const LESSON_ICONS = {
  // 1 Reading the road
  "stop-or-give-way": {
    s: "M6.2 3h4.6L14 6.2v4.6L10.8 14H6.2L3 10.8V6.2zM12 13.5h9.5l-4.75 8z",
    b: "M6.2 3h4.6L14 6.2v4.6L10.8 14H6.2L3 10.8V6.2z",
  },
  "red-amber-green": {
    s: lightHousing,
    b: "M7 2.5h10v19H7z",
    f: circle(12, 7, 1.8),
  },
  "lights-are-dead": {
    s: `${lightHousing}M3.5 3.5l17 17`,
  },
  "keep-left-and-lines": {
    s: "M4 3v18M20 3v18M12 4v3M12 10.5v3M12 17v3M8 19V6.5M5.8 8.7 8 6.5l2.2 2.2",
    b: "M4 3h8v18H4z",
  },
  "crossings-and-kerbs": {
    s: "M2.5 4.5h19M2.5 19.5h19",
    f: "M3.5 7h2.4v10H3.5zM8.3 7h2.4v10H8.3zM13.1 7h2.4v10h-2.4zM17.9 7h2.4v10h-2.4z",
  },

  // 2 Signs and signals
  "sign-shapes": {
    s: `M12 2.5l4.5 7.5h-9z${circle(7, 16.5, 3.8)}M13.5 12.8h7.5v7.5h-7.5z`,
    b: circle(7, 16.5, 3.8),
  },
  "must-and-must-not": {
    s: `${circle(6.8, 12, 4.8)}M4.4 12h4.3M7.2 10.2 9 12l-1.8 1.8${circle(17.2, 12, 4.8)}M13.8 8.6l6.8 6.8`,
    b: circle(6.8, 12, 4.8),
  },
  "warning-signs": WarningIcon,
  "information-signs": {
    s: "M12 21.5V3M12 4.5h6.5l2.5 2.5-2.5 2.5H12M12 11.5H5.5L3 14l2.5 2.5H12",
    b: "M12 4.5h6.5l2.5 2.5-2.5 2.5H12zM12 11.5H5.5L3 14l2.5 2.5H12z",
  },
  "who-wins": {
    s: "M2.5 20.5h19M9 20.5V9h6v11.5M3.5 20.5v-7h5.5M15 20.5v-5h5.5v5M12 3.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z",
    b: "M9 9h6v11.5H9z",
  },
  "arms-and-lights": {
    s: "M2.5 20.5v-7l3-4.5H14v11.5zM6.2 13.5l1.7-2.5H11v2.5zM14 12.5h4.5V6",
    b: "M2.5 20.5v-7l3-4.5H14v11.5z",
    f: circle(18.5, 4.6, 1.5),
  },

  // 3 The model town board
  "board-features": {
    s: "M3 4h14v11.5H3zM10 4v11.5M3 9.75h14M21 21l-8.2-8.2",
    b: "M3 4h14v11.5H3z",
    f: circle(12.4, 12.4, 1.4),
  },
  "lanes-and-angles": {
    s: "M3.5 20h17M3.5 20l11.5-13.5M10 20a6.5 6.5 0 0 0-2.3-4.9M11.5 6.6 15 6.5l-.2 3.4",
  },
  "four-lane-code": {
    s: "M3 3v18M21 3v18M7.5 4v3M7.5 10.5v3M7.5 17v3M12 4v3M12 10.5v3M12 17v3M16.5 4v3M16.5 10.5v3M16.5 17v3",
    b: "M7.5 3H12v18H7.5z",
  },
  "three-lane-code": {
    s: "M3 3v18M21 3v18M9 4v3M9 10.5v3M9 17v3M15 4v3M15 10.5v3M15 17v3",
    b: "M3 3h6v18H3z",
  },
  "angle-and-flush": {
    s: "M2.5 4.5h19M4 4.5l3.5 10M10 4.5l3.5 10M16 4.5l3.5 10M5 20.5h15",
    b: "M10 4.5h6l3.5 10h-6z",
  },
  "shortest-longest": {
    s: "M5 19l1.8-1.8M9.1 14.9l1.8-1.8M13.1 10.9l1.8-1.8M17.2 6.8 19 5M5 19V9a4 4 0 0 1 4-4h10",
    f: circle(5, 19, 1.9) + circle(19, 5, 1.9),
  },

  // 4 What happens next?
  "read-the-road-ahead": {
    s: `M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z${circle(12, 12, 3.2)}`,
    b: circle(12, 12, 3.2),
    f: circle(12, 12, 1.2),
  },
  "child-behind-the-matatu": {
    s: `${van}${circle(21, 11, 1.4)}M21 13v4M21 17l-1.3 2.5M21 17l1.3 2.5M19.4 14.8h3.2`,
    b: vanBody,
  },
  "boda-in-the-gap": {
    s: `${circle(5.5, 16.5, 3)}${circle(18.5, 16.5, 3)}M5.5 16.5 9.5 10.5h5.5l3.5 6M15.5 10.5l1.5-4.5h2.5M9.5 10.5l-1-2.5h3M11 16.5h3.5`,
    b: "M9.5 10.5h5.5l-.5 6H11z",
  },
  "stops-anywhere": {
    s: `${van}M19 8.5s-3-2.4-3-4.7a3 3 0 0 1 6 0c0 2.3-3 4.7-3 4.7z`,
    b: vanBody,
    f: circle(19, 3.9, 1),
  },
  "doors-animals-potholes": {
    s: `${carTop(5, 3, 7.5, 18)}M12.5 9l6.5 4.5`,
    b: "M12.5 9l6.5 4.5-6.5.5z",
  },
  "commentary-drive": {
    s: "M4 4.5h16v11.5h-9l-4.5 4v-4H4zM8 8.5h8M8 12h5",
    b: "M4 4.5h16v11.5h-9l-4.5 4v-4H4z",
  },

  // 5 In the driver's seat
  "find-it-without-looking": {
    s: "M4 9.5h4v10H4zM10 12h4v7.5h-4zM16 5.5h4v14h-4z",
    b: "M4 9.5h4v10H4zM10 12h4v7.5h-4zM16 5.5h4v14h-4z",
  },
  "cockpit-drill": {
    s: `${circle(7, 12, 4.2)}M11.2 12H21M17.5 12v3M20.5 12v2.5`,
    b: circle(7, 12, 4.2),
    f: circle(7, 12, 1.3),
  },
  "warning-lights": {
    s: `${circle(12, 12, 6)}M12 9v3.6M12 15h.01M4.6 6.5a8.5 8.5 0 0 0 0 11M19.4 6.5a8.5 8.5 0 0 1 0 11`,
    b: circle(12, 12, 6),
  },
  "moving-off": {
    s: `M6.3 16.5H5v-4L7.5 9h7l3.5 3.5h2.2c.7 0 1.3.6 1.3 1.3v2.7h-1.2M9.7 16.5h5.6${circle(8, 16.6, 1.8)}${circle(17, 16.6, 1.8)}M1.5 11h2.5M1 14h2.5`,
    b: "M5 16.5v-4L7.5 9h7l3.5 3.5h2.2c.7 0 1.3.6 1.3 1.3v2.7z",
  },
  "stopping-and-parking": {
    s: "M4 3.5h16v17H4zM9.5 17V7.5H13a3 3 0 0 1 0 6H9.5",
    b: "M4 3.5h16v17H4z",
  },
  "the-right-gear": {
    s: "M6 5v14M12 5v14M18 5v7M6 12h12",
    f:
      circle(6, 5, 1.7) +
      circle(12, 5, 1.7) +
      circle(18, 5, 1.7) +
      circle(6, 19, 1.7) +
      circle(12, 19, 1.7),
  },

  // 6 Talking to the road
  "mirror-signal-manoeuvre": {
    s: "M11 5.5 4 12l7 6.5V15h5V9h-5zM19 8.5l2-1.5M19.5 12h2M19 15.5l2 1.5",
    b: "M11 5.5 4 12l7 6.5V15h5V9h-5z",
  },
  "mirrors-and-blind-spots": {
    s: `M4.5 8.2C6.3 6.6 8.9 5.5 12 5.5c6 0 9.5 6.5 9.5 6.5s-1 1.9-3 3.7M15 17.8c-.9.4-1.9.7-3 .7-6 0-9.5-6.5-9.5-6.5s.6-1.2 1.8-2.6M9.8 9.8a3.2 3.2 0 0 0 4.4 4.4M3.5 3.5l17 17`,
  },
  "signal-timing": {
    s: `${circle(12, 13.5, 7.5)}M10 2.5h4M12 2.5v3.5M12 13.5l3.2-3.2M18.6 6.6l1.3-1.3`,
    b: circle(12, 13.5, 7.5),
  },
  "horn-and-headlights": {
    s: "M11 5.5C6.5 5.5 3.5 8.5 3.5 12s3 6.5 7.5 6.5zM14.5 7.5h6M14.5 10.5h6M14.5 13.5h6M14.5 16.5h6",
    b: "M11 5.5C6.5 5.5 3.5 8.5 3.5 12s3 6.5 7.5 6.5z",
  },
  "who-you-give-way-to": {
    s: "M12.5 7.8l-2 5.7 3 3.5v4.5M10.5 13.5 7.8 21M11.8 9.2 8.5 11v3M12.4 8.4l2.6 3 3 .6",
    f: circle(13.5, 4.5, 2),
  },

  // 7 Junctions, turns and overtaking
  "turning-at-junctions": {
    s: "M7 21V12.5a4.5 4.5 0 0 1 4.5-4.5h8.5M16.5 4.5 20 8l-3.5 3.5",
  },
  "real-roundabouts": {
    s: "M13.13 5.6A6.5 6.5 0 0 1 18.48 12.57M20.89 10.17 18.48 12.57 16.51 9.78M16.98 16.18A6.5 6.5 0 0 1 8.27 17.32M9.14 20.62 8.27 17.32 11.66 17.01M5.89 14.22A6.5 6.5 0 0 1 9.25 6.11M5.97 5.21 9.25 6.11 7.83 9.2",
    b: circle(12, 12, 3),
  },
  overtaking: {
    s: `${carTop(4.5, 9.5, 5, 7.5)}M7 21.5c0-3 9-3 9-7s-9-4-9-7V3M4.5 5.5 7 3l2.5 2.5`,
    b: "M4.5 9.5h5v7.5h-5z",
  },
  "bends-and-hills": {
    s: "M8 21v-3.5c0-3.5 8-3.5 8-7S8 7 8 4.5V3.5M5.5 6 8 3.5 10.5 6",
  },
  "reversing-and-turns": {
    s: "M8 20.5V10a4.5 4.5 0 0 1 9 0v4.5M14 11.8l3 3 3-3",
  },
  "crossings-and-hill-parking": {
    s: "M4 5.5l16 9M20 5.5l-16 9M12 10v11.5M8.5 21.5h7",
    f: circle(12, 10, 1.4),
  },

  // 8 Speed and space
  "speed-limits": {
    s: `${circle(12, 12, 9)}${circle(12, 12, 6)}M10.6 9.2H8.3L8 11.4c1.6-.5 2.7.2 2.7 1.4 0 1.1-.9 1.8-1.7 1.8-.6 0-1.1-.3-1.4-.7M14.7 9.2c1 0 1.6 1.2 1.6 2.8s-.6 2.8-1.6 2.8-1.6-1.2-1.6-2.8.6-2.8 1.6-2.8z`,
    b: `${circle(12, 12, 9)}`,
  },
  "thirty-or-fifty": {
    s: "M3.5 17a8.5 8.5 0 1 1 17 0M12 17l4.2-5.2M5.8 11.2l1.5 1M12 8.5V10M18.2 11.2l-1.5 1",
    f: circle(12, 17, 1.6),
  },
  "stopping-distance": {
    s: "M3.5 7.5v9M20.5 7.5v9M3.5 12h17M6.2 9.3 3.5 12l2.7 2.7M17.8 9.3l2.7 2.7-2.7 2.7",
  },
  "four-second-rule": {
    s: "M6 3.5h12M6 20.5h12M7.5 3.5c0 5 9 5 9 8.5s-9 3.5-9 8.5M16.5 3.5c0 5-9 5-9 8.5s9 3.5 9 8.5",
    b: "M8.5 20.5c0-2.5 3.5-3.5 3.5-5 0 1.5 3.5 2.5 3.5 5z",
  },
  coasting: {
    s: `${circle(12, 12, 8.5)}M9 16V8l6 8V8`,
    b: circle(12, 12, 8.5),
  },
  "space-around-you": {
    s: `${carTop(9, 7, 6, 10)}M12 2.5a9.5 9.5 0 0 1 3.5.7M19.6 6.3a9.5 9.5 0 0 1 1.2 3M21.4 13.5a9.5 9.5 0 0 1-1.2 3.3M17.3 20a9.5 9.5 0 0 1-3.3 1.3M10 21.3A9.5 9.5 0 0 1 6.7 20M3.8 16.8a9.5 9.5 0 0 1-1.2-3.3M2.6 9.3a9.5 9.5 0 0 1 1.2-3M8.5 3.2A9.5 9.5 0 0 1 12 2.5`,
    b: "M9 7h6v10H9z",
  },

  // 9 You, the driver
  "tired-eyes": {
    s: "M3.5 10.5c2.5 3 5.5 4.5 8.5 4.5s6-1.5 8.5-4.5M6 13.5 4.5 15.5M12 15v2.5M18 13.5l1.5 2M15 3.5h3.5L15 7.5h3.5",
  },
  "the-phone": {
    s: "M7.5 2.5h9v19h-9zM10.5 18.5h3M3.5 3.5l17 17",
    b: "M7.5 2.5h9v19h-9z",
  },
  "alcohol-and-drugs": {
    s: "M5.5 5h9.5v14.5a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5zM15 8h2.5a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H15M9 9v8.5M11.5 9v8.5",
    b: "M5.5 5h9.5v3H5.5z",
  },
  "belts-and-children": {
    s: `${circle(12, 5, 2.5)}M5.5 21v-5.5a6.5 6.5 0 0 1 13 0V21M7 10.8 17.5 20.5`,
    b: "M5.5 21v-5.5a6.5 6.5 0 0 1 13 0V21z",
  },
  "road-rage": {
    s: `${circle(12, 12, 9)}M7.3 8.3l3 1.4M16.7 8.3l-3 1.4M8.5 16.5c2-2 5-2 7 0`,
    b: circle(12, 12, 9),
    f: circle(9, 11.5, 1.1) + circle(15, 11.5, 1.1),
  },

  // 10 Bad conditions and emergencies
  "night-driving": {
    s: "M16.5 15.5A7.5 7.5 0 1 1 8.5 4.5a6 6 0 0 0 8 11zM18 3v4M16 5h4",
    b: "M16.5 15.5A7.5 7.5 0 1 1 8.5 4.5a6 6 0 0 0 8 11z",
  },
  "rain-and-aquaplaning": {
    s: "M7 15a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 7a3.9 3.9 0 0 1 .5 8zM8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5",
    b: "M7 15a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 7a3.9 3.9 0 0 1 .5 8z",
  },
  "fog-dust-mud": {
    s: "M3.5 6.5h11M17.5 6.5h3M6 10.5h14.5M3.5 14.5h9M15.5 14.5h5M7 18.5h10",
  },
  skids: {
    s: `${carTop(9.5, 2.5, 5, 7)}M9.5 21.5c0-4 4-4 4-7.5M14.5 21.5c0-4 4-4 4-7.5`,
    b: "M9.5 2.5h5v7h-5z",
  },
  "braking-hard": {
    s: `${circle(11, 13, 8)}${circle(11, 13, 2.5)}M15.5 4.5a8.6 8.6 0 0 1 4.2 4.4l-3 1.4a5.4 5.4 0 0 0-2.6-2.7z`,
    b: circle(11, 13, 8),
    f: "M15.5 4.5a8.6 8.6 0 0 1 4.2 4.4l-3 1.4a5.4 5.4 0 0 0-2.6-2.7z",
  },
  "when-the-car-fails": {
    s: `${circle(10, 14, 7.5)}${circle(10, 14, 3)}M17.5 3l.6 2.4 2.4-.9-1.1 2.3 2.1 1.1-2.4.6`,
    b: circle(10, 14, 7.5),
  },
  "stuck-and-in-the-dark": {
    s: `${circle(12, 10, 6.5)}${circle(12, 10, 2)}M2.5 16.5c1.6-1.3 3.4-1.3 5 0s3.4 1.3 5 0 3.4-1.3 5 0 3 1.3 4 .3M3.5 20.5c1.6-1.3 3.4-1.3 5 0s3.4 1.3 5 0 3.4-1.3 5 0`,
    b: "M2.5 16.5c1.6-1.3 3.4-1.3 5 0s3.4 1.3 5 0 3.4-1.3 5 0 3 1.3 4 .3V21h-19z",
  },

  // 11 Your car
  "walk-around": {
    s: `${carTop(9.25, 7, 5.5, 10)}M20.5 12a8.5 8.5 0 1 1-2.5-6M18.8 2.5v3.8H15`,
    b: "M9.25 7h5.5v10h-5.5z",
  },
  "checks-from-the-seat": {
    s: "M12 3.5s6 6.6 6 10.5a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5zM9 14h6M10 17h4",
    b: "M12 3.5s6 6.6 6 10.5a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5z",
  },
  "symptom-cause-fix": {
    s: "M14.5 3.5a4.5 4.5 0 0 0-4.2 6.1L3.5 16.4a2.1 2.1 0 0 0 3 3l6.8-6.8a4.5 4.5 0 0 0 6.1-4.2l-2.6 2.6-2.8-.6-.6-2.8z",
    b: "M14.5 3.5a4.5 4.5 0 0 0-4.2 6.1L3.5 16.4a2.1 2.1 0 0 0 3 3l6.8-6.8a4.5 4.5 0 0 0 6.1-4.2l-2.6 2.6-2.8-.6-.6-2.8z",
  },
  "loads-and-limits": {
    s: "M8 9h8l3 11.5H5zM9.5 9V7.5a2.5 2.5 0 0 1 5 0V9",
    b: "M8 9h8l3 11.5H5z",
  },

  // 12 At a crash
  "make-it-safe": {
    s: "M12 3l9 15.5H3zM12 8.2l4.6 7.8H7.4zM6 18.5 4.5 21M18 18.5l1.5 2.5",
    b: "M12 3l9 15.5H3z",
  },
  "calling-for-help": {
    s: "M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2C10 18.5 4.5 13 4.5 5.5a2 2 0 0 1 2-2zM15 3.5A5.5 5.5 0 0 1 20.5 9M15 7a2 2 0 0 1 2 2",
    b: "M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2C10 18.5 4.5 13 4.5 5.5a2 2 0 0 1 2-2z",
  },
  "dr-abc": {
    s: "M2.5 12.5h4l2-5 3.5 10 2.5-7 1.5 2h5.5",
  },
  "bleeding-burns-shock": {
    s: "M3.5 7.5h17v12h-17zM9 7.5V5h6v2.5M12 10.5v6M9 13.5h6",
    b: "M3.5 7.5h17v12h-17z",
  },
  "recovery-and-reporting": {
    s: "M6 4.5h12v16H6zM9 3h6v3H9zM9 10h6M9 13.5h6M9 17h3.5",
    b: "M6 4.5h12v16H6z",
  },

  // 13 Licence, law and test day
  "act-and-code": {
    s: "M12 4.5v15.5M8 20.5h8M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z",
    b: "M2.5 13a2.5 2.5 0 0 0 5 0zM16.5 13a2.5 2.5 0 0 0 5 0z",
    f: circle(12, 4, 1.4),
  },
  "pdl-and-l-plates": LearnerIcon,
  "licence-classes": {
    s: `M3 5.5h18v13H3z${circle(8, 10.5, 2)}M5 15.5a3 3 0 0 1 6 0M13.5 10h4.5M13.5 13.5h4.5`,
    b: "M3 5.5h18v13H3z",
  },
  "documents-and-fines": {
    s: "M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z",
    b: "M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z",
    f: "M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z",
  },
  "people-and-goods": {
    s: `${circle(7.5, 7, 2.5)}M3 20v-3a4.5 4.5 0 0 1 9 0v3M13.5 11.5h7v9h-7zM15.7 11.5v3h2.6v-3`,
    b: "M13.5 11.5h7v9h-7z",
  },
  "test-day": {
    s: `${CalendarIcon.s}M9 15l2 2 4-4.5`,
    b: CalendarIcon.b,
  },
} as const satisfies Record<LessonId, IconDef>;

/** A lesson's icon; a book for an id the course does not know. */
export function lessonIcon(lessonId: string): IconDef {
  return (LESSON_ICONS as Record<string, IconDef>)[lessonId] ?? BookIcon;
}
