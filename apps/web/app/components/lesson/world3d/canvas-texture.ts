/**
 * A picture drawn in the page (a duka's name board, a glow, a sign's face)
 * as a texture. Where there is no page to draw on (a test in Node), a blank
 * texture stands in, so the scene graph is the same.
 */
import * as THREE from "three";

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void,
): THREE.Texture {
  if (typeof document === "undefined") return new THREE.Texture();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Texture();
  draw(ctx, canvas);
  return new THREE.CanvasTexture(canvas);
}
