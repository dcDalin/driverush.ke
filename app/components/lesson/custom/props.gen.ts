/**
 * The lesson scenes' people, trees and buildings: pictures of Kenney's
 * free models (CC0), taken from a lowered camera
 * (`npm run build:lesson-props`). Made by that script: do not edit. Sizes
 * are in the scenes' own units; each stands on the middle of its bottom
 * edge.
 */
export const PROPS = {
  "woman-right": {
    src: "/assets/lesson/props/woman-right.webp?v=341c205a",
    w: 13.8,
    h: 19,
  },
  "woman-down": {
    src: "/assets/lesson/props/woman-down.webp?v=f6b05ef1",
    w: 18.6,
    h: 19,
  },
  "man-right": {
    src: "/assets/lesson/props/man-right.webp?v=97b3d3de",
    w: 11.8,
    h: 19,
  },
  "man-down": {
    src: "/assets/lesson/props/man-down.webp?v=414cf6ef",
    w: 20.8,
    h: 19,
  },
  "child-down": {
    src: "/assets/lesson/props/child-down.webp?v=0b60c4b9",
    w: 17.8,
    h: 15,
  },
  "child-right": {
    src: "/assets/lesson/props/child-right.webp?v=71d7faee",
    w: 7.6,
    h: 15,
  },
  "child-waiting": {
    src: "/assets/lesson/props/child-waiting.webp?v=9795982b",
    w: 18.2,
    h: 15,
  },
  "tree-oak": {
    src: "/assets/lesson/props/tree-oak.webp?v=047cf3aa",
    w: 27.8,
    h: 44,
  },
  "tree-round": {
    src: "/assets/lesson/props/tree-round.webp?v=97b3339a",
    w: 37.4,
    h: 40,
  },
  "tree-palm": {
    src: "/assets/lesson/props/tree-palm.webp?v=4093fe2c",
    w: 42,
    h: 46,
  },
  shop: {
    src: "/assets/lesson/props/shop.webp?v=b6d773ea",
    w: 80.4,
    h: 62,
  },
  "block-a": {
    src: "/assets/lesson/props/block-a.webp?v=680b2e49",
    w: 37.2,
    h: 62,
  },
  "block-b": {
    src: "/assets/lesson/props/block-b.webp?v=d2de03e3",
    w: 37.6,
    h: 62,
  },
  "block-c": {
    src: "/assets/lesson/props/block-c.webp?v=c66191a3",
    w: 92.6,
    h: 62,
  },
} as const;

export type PropName = keyof typeof PROPS;
