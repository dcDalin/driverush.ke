/**
 * The ground of a 3D stage, taken from its drawing: the flat as the 2.5D
 * stage drew it (`iso-stage.tsx`), with everything that stands up taken
 * out, drawn straight from above onto a canvas. So every lane line, zebra,
 * painted word and kerb line in 3D is the one the lesson drew and is judged
 * on, sharp and in the same place.
 *
 * A part of the ground that moves (a strip of road scrolling by) is taken
 * on its own, as a layer the 3D stage slides as the drawing does.
 */
const dataUrls = new Map<string, Promise<string>>();

/** A picture as a data address, so it shows inside an SVG drawn as an image. */
function asDataUrl(src: string): Promise<string> {
  let found = dataUrls.get(src);
  if (!found) {
    found = fetch(src)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => "");
    dataUrls.set(src, found);
  }
  return found;
}

/** The ground's tile patterns, with their pictures carried inside. */
async function patternsOf(svg: SVGSVGElement): Promise<string> {
  const defs = [...svg.querySelectorAll("pattern[id^='ls-']")];
  const out: string[] = [];
  for (const pattern of defs) {
    const copy = pattern.cloneNode(true) as SVGPatternElement;
    for (const image of copy.querySelectorAll("image")) {
      const href = image.getAttribute("href");
      if (!href) continue;
      const data = await asDataUrl(href);
      if (data) image.setAttribute("href", data);
      else image.remove();
    }
    out.push(copy.outerHTML);
  }
  return `<defs>${out.join("")}</defs>`;
}

function moving(el: Element): boolean {
  return (
    typeof (el as SVGElement).getAnimations === "function" &&
    (el as SVGElement)
      .getAnimations()
      .some((a) => a.playState === "running" || a.playState === "paused")
  );
}

/** Takes the uprights, and the given moving parts, out of a copy. */
function strip(copy: Element, skip: (el: Element) => boolean) {
  for (const el of [...copy.querySelectorAll("*")]) {
    if (el.hasAttribute("data-upright") || skip(el)) el.remove();
  }
}

function draw(
  markup: string,
  view: { x: number; y: number; w: number; h: number },
  scale: number,
): Promise<HTMLCanvasElement> {
  const w = Math.max(1, Math.round(view.w * scale));
  const h = Math.max(1, Math.round(view.h * scale));
  // A drawing made into a picture has no web fonts: name ones every phone has.
  const body = markup.replace(
    /system-ui,?\s*sans-serif|system-ui/g,
    "Helvetica, Arial, sans-serif",
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${view.x} ${view.y} ${view.w} ${view.h}" font-family="Helvetica, Arial, sans-serif">${body}</svg>`;
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")?.drawImage(image, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The ground could not be drawn."));
    };
    image.src = url;
  });
}

export type GroundLayer = {
  /** The element: where it is now gives where the layer is. */
  el: SVGGraphicsElement;
  canvas: HTMLCanvasElement;
  /** Its box in its own units (before it moves). */
  box: { x: number; y: number; w: number; h: number };
  /** Paint on a raised block: its height, placed by its parent. */
  z?: number;
};

export type GroundPicture = {
  base: HTMLCanvasElement;
  layers: GroundLayer[];
  /** What the drawing was when taken, to tell when it changes. */
  stamp: string;
};

/** The paint a picture of the drawing needs, read off the live page. */
const PAINT = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "display",
  "visibility",
] as const;

/**
 * Copies each element's computed paint onto its copy, so paint set by a
 * class or an animation (a lamp lit by CSS, a line coloured by a class)
 * is in the picture too. A fill that points at a pattern is pointed at it
 * by name again (the computed value carries the page's address).
 */
export function inlinePaint(source: Element, copy: Element) {
  const from = [source, ...source.querySelectorAll("*")];
  const to = [copy, ...copy.querySelectorAll("*")];
  if (from.length !== to.length) return;
  for (let i = 0; i < from.length; i += 1) {
    const live = from[i]!;
    const el = to[i]!;
    if (!(live instanceof SVGElement)) continue;
    const style = getComputedStyle(live);
    let css = "";
    for (const name of PAINT) {
      let value = style.getPropertyValue(name);
      if (!value) continue;
      value = value.replace(/url\(["']?[^"')]*#([^"')]+)["']?\)/g, "url(#$1)");
      css += `${name}:${value};`;
    }
    el.setAttribute("style", css + (el.getAttribute("style") ?? ""));
  }
}

/** What of the ground is drawn, without its uprights: changes mean a new picture. */
export function groundStamp(ground: SVGGElement): string {
  const copy = ground.cloneNode(true) as Element;
  strip(copy, () => false);
  return copy.innerHTML;
}

/** A box grown on every side (a line's box has no height of its own). */
function padded(b: DOMRect, by: number) {
  return {
    x: b.x - by,
    y: b.y - by,
    w: b.width + by * 2,
    h: b.height + by * 2,
  };
}

/**
 * The flat `width` by `height` of a stage, from above, at `scale` canvas
 * pixels to a unit, with its moving parts, and the paint on its raised
 * blocks, as layers of their own.
 */
export async function pictureGround(
  svg: SVGSVGElement,
  ground: SVGGElement,
  width: number,
  height: number,
  scale: number,
): Promise<GroundPicture> {
  const defs = await patternsOf(svg);
  // Paint on raised blocks: laid on the block's top in 3D, not under it.
  const tops = [...ground.querySelectorAll("[data-on-top]")].filter(
    (el) =>
      !el.closest("[data-upright]") &&
      !el.parentElement?.closest("[data-on-top]"),
  ) as SVGGElement[];
  // The moving parts that are ground (not only uprights inside them).
  const live = [...ground.querySelectorAll("g")].filter(
    (el) =>
      !el.closest("[data-upright]") &&
      !el.closest("[data-on-top]") &&
      moving(el) &&
      !el.parentElement?.closest("g[data-live-layer]"),
  ) as SVGGElement[];
  live.forEach((el, i) => el.setAttribute("data-live-layer", String(i)));
  try {
    const copy = ground.cloneNode(true) as Element;
    inlinePaint(ground, copy);
    strip(
      copy,
      (el) =>
        el.hasAttribute("data-live-layer") || el.hasAttribute("data-on-top"),
    );
    const stamp = copy.innerHTML;
    // Grass under anything the scene leaves undrawn (a strip on a bigger
    // slab), as the drawing's slab would be.
    const under = `<rect x="0" y="0" width="${width}" height="${height}" fill="url(#ls-grass) #177a2e" style="fill:url(#ls-grass) #177a2e"/>`;
    const base = await draw(
      defs + under + copy.innerHTML,
      { x: 0, y: 0, w: width, h: height },
      scale,
    );
    const layers: GroundLayer[] = [];
    const take = async (el: SVGGElement, z?: number) => {
      const part = el.cloneNode(true) as Element;
      inlinePaint(el, part);
      part.removeAttribute("transform");
      part.removeAttribute("class");
      // Keep its paint, not its movement.
      const style = part.getAttribute("style") ?? "";
      part.setAttribute(
        "style",
        style.replace(/(^|;)\s*(transform|animation)[^;]*;?/g, "$1"),
      );
      strip(part, () => false);
      if (!part.innerHTML.trim()) return;
      const bbox = el.getBBox();
      if (bbox.width < 0.5 && bbox.height < 0.5) return;
      const box = padded(bbox, 3);
      // Long strips are drawn less sharply, to stay inside a texture.
      const fit = Math.min(scale, 4096 / Math.max(box.w, box.h));
      const canvas = await draw(defs + part.outerHTML, box, fit);
      layers.push({ el, canvas, box, z });
    };
    for (const el of live) await take(el);
    for (const el of tops)
      await take(el, Number(el.getAttribute("data-on-top")) || 0);
    return { base, layers, stamp };
  } finally {
    live.forEach((el) => el.removeAttribute("data-live-layer"));
  }
}

/** Where an element of the drawing is on the flat now: its matrix there. */
export function flatMatrix(
  el: SVGGraphicsElement,
  ground: SVGGElement,
): DOMMatrix | null {
  const g = ground.getCTM();
  const e = el.getCTM();
  if (!g || !e) return null;
  return g.inverse().multiply(e);
}
