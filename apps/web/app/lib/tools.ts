/**
 * Internal authoring tools — the `/tools` dashboard. DriveRush ships its
 * learning content hardcoded (no database), so these are small in-browser
 * utilities for *producing* that content. The sidebar in
 * `app/routes/tools/_layout.tsx` and the `/tools` landing both render this list.
 */
import type { IconDef } from "@workspace/ui/components/icons/icons";
import {
  BookIcon,
  CropIcon,
  GridIcon,
  ImageIcon,
  LinkIcon,
  PlayIcon,
  RoadIcon,
  Sign3DIcon,
  SoundIcon,
  StarIcon,
} from "@workspace/ui/components/icons/icons";

export type ToolStatus = "live" | "soon";

export type Tool = {
  /** URL slug under `/tools`, e.g. `"image-coords"`. */
  slug: string;
  /** Full route path, e.g. `"/tools/image-coords"`. */
  path: string;
  title: string;
  /** One-line description for the sidebar / landing card. */
  blurb: string;
  icon: IconDef;
  status: ToolStatus;
};

export const TOOLS: Tool[] = [
  {
    slug: "image-coords",
    path: "/tools/image-coords",
    title: "Image coordinates",
    blurb:
      "Map focus regions on the road-sign sheet — drag a crop box, set the name & metadata, preview the zoom-and-blur playback, then save to app/data/road-signs-pelican.json (the trainer's source of truth).",
    icon: CropIcon,
    status: "live",
  },
  {
    slug: "sign-3d",
    path: "/tools/sign-3d",
    title: "3D sign mapper",
    blurb:
      "Preview each road-sign GLB, tune its name, note, audio and 3D framing (yaw / pitch / zoom), reorder, then save to app/data/road-signs-3d.json — the 3D trainer's source of truth. Flags any model that isn't mapped yet.",
    icon: Sign3DIcon,
    status: "live",
  },
  {
    slug: "share",
    path: "/tools/share",
    title: "Share builder",
    blurb:
      "Tag any DriveRush link with UTMs before posting — pick a channel preset, set the campaign, copy the tagged URL. Keeps GA attribution clean and the campaign vocabulary consistent.",
    icon: LinkIcon,
    status: "live",
  },
  {
    slug: "lessons",
    path: "/tools/lessons",
    title: "Theory lessons",
    blurb:
      "Every theory lesson, to play as a preview: every block open, the answers marked, nothing saved. Edit the lesson's MDX file and it updates as you save. How to write one: docs/lessons.md.",
    icon: BookIcon,
    status: "live",
  },
  {
    slug: "lesson-icons",
    path: "/tools/lesson-icons",
    title: "Lesson icons",
    blurb:
      "Every theory lesson's icon as the course page shows it: to do, done, next and locked, tilted and upright, light and dark, in its chapter's colour. Draw a new lesson's icon in app/components/lesson/lesson-glyphs.ts and check it here.",
    icon: GridIcon,
    status: "live",
  },
  {
    slug: "board-network",
    path: "/tools/board-network",
    title: "Board lane network",
    blurb:
      "Every lane, turn, U-turn and parking move on the Model Town Board, drawn flat for checking. Pick a start and an end to see the route the lessons will teach, step by step, and the list of rules a driving school still has to confirm.",
    icon: RoadIcon,
    status: "live",
  },
  {
    slug: "sponsor",
    path: "/tools/sponsor",
    title: "Sponsor check",
    blurb:
      "A sponsoring driving school before it goes live: its car paint flat and in 3D from every seat, its logo on the brass plate and painted on the board, and the lines and card that name it.",
    icon: StarIcon,
    status: "live",
  },
  {
    slug: "shots",
    path: "/tools/shots",
    title: "Shot editor",
    blurb:
      "Place the board director's camera shots on the real table: move the camera and its aim, scrub a shot, preview it, and save it for the board and the lessons to play.",
    icon: PlayIcon,
    status: "live",
  },
  {
    slug: "sprite-slicer",
    path: "/tools/sprite-slicer",
    title: "Sprite slicer",
    blurb:
      "Cut a sign sheet into individual PNG/SVG assets with consistent padding. Planned.",
    icon: ImageIcon,
    status: "soon",
  },
  {
    slug: "audio-namer",
    path: "/tools/audio-namer",
    title: "Audio namer",
    blurb:
      "Record or attach the spoken name for each sign and batch-export the audio map. Planned.",
    icon: SoundIcon,
    status: "soon",
  },
];

/** Look up a tool by slug. */
