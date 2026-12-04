/**
 * Draws the made-up "Savanna Tyres" ad's pictures for the promotions
 * fixture (seed/fixtures/promos/savanna-tyres/): a 1536 x 512 billboard, a
 * 1024 x 384 shop board, a 512 x 512 logo, a 1024 x 341 roof board (the
 * board's cars) and a 2048 x 384 classroom banner, as SVG rendered to WebP
 * by sharp. A fictional brand, for local testing only.
 *
 *   npx tsx seed/src/promo-art.ts
 */
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const OUT = fileURLToPath(
  new URL("../fixtures/promos/savanna-tyres/", import.meta.url),
);

const GREEN = "#1f6f43";
const DEEP = "#0f2d1c";
const SUN = "#f6c344";
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";

/** A tyre seen side on: tread blocks round a dark wall and a silver hub. */
function tyre(cx: number, cy: number, r: number) {
  const blocks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const deg = (a * 180) / Math.PI;
    return `<rect x="${x - r * 0.07}" y="${y - r * 0.12}" width="${r * 0.14}" height="${r * 0.24}" rx="${r * 0.03}" fill="#1b1b1b" transform="rotate(${deg} ${x} ${y})"/>`;
  }).join("");
  return `
    ${blocks}
    <circle cx="${cx}" cy="${cy}" r="${r * 0.96}" fill="#222"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.62}" fill="#3a3a3a"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.5}" fill="#c9ced3"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.16}" fill="#7d858c"/>
    ${Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      return `<circle cx="${cx + Math.cos(a) * r * 0.32}" cy="${cy + Math.sin(a) * r * 0.32}" r="${r * 0.05}" fill="#5c646b"/>`;
    }).join("")}`;
}

const billboard = `
<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="512" viewBox="0 0 1536 512">
  <rect width="1536" height="512" fill="${GREEN}"/>
  <path d="M0 430 Q 380 380 760 430 T 1536 420 L1536 512 L0 512 Z" fill="${DEEP}"/>
  <rect x="0" y="0" width="1536" height="14" fill="${SUN}"/>
  ${tyre(260, 256, 170)}
  <text x="500" y="230" font-family="${FONT}" font-size="132" font-weight="800" fill="#ffffff" letter-spacing="2">SAVANNA</text>
  <text x="504" y="330" font-family="${FONT}" font-size="88" font-weight="700" fill="${SUN}" letter-spacing="14">TYRES</text>
  <text x="504" y="400" font-family="${FONT}" font-size="40" font-weight="500" fill="#e8f3ec">Grip for every Kenyan road</text>
</svg>`;

const shopBoard = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="384" viewBox="0 0 1024 384">
  <rect width="1024" height="384" fill="#ffffff"/>
  <rect x="12" y="12" width="1000" height="360" rx="24" fill="none" stroke="${GREEN}" stroke-width="12"/>
  ${tyre(170, 192, 112)}
  <text x="330" y="180" font-family="${FONT}" font-size="96" font-weight="800" fill="${GREEN}">Savanna</text>
  <text x="334" y="262" font-family="${FONT}" font-size="58" font-weight="700" fill="${DEEP}" letter-spacing="10">TYRES</text>
  <text x="334" y="318" font-family="${FONT}" font-size="30" font-weight="500" fill="#4b5b52">Tyres · Alignment · Balancing</text>
</svg>`;

const logo = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  ${tyre(256, 256, 220)}
  <circle cx="256" cy="256" r="110" fill="${GREEN}"/>
  <text x="256" y="300" text-anchor="middle" font-family="${FONT}" font-size="140" font-weight="800" fill="#ffffff">S</text>
</svg>`;

// The roof board on the board's cars: 1.35 m by 0.45 m, as the liveries'.
const topBoard = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="341" viewBox="0 0 1024 341">
  <rect width="1024" height="341" fill="${GREEN}"/>
  <rect x="0" y="0" width="1024" height="12" fill="${SUN}"/>
  ${tyre(170, 176, 118)}
  <text x="330" y="176" font-family="${FONT}" font-size="104" font-weight="800" fill="#ffffff">SAVANNA</text>
  <text x="334" y="262" font-family="${FONT}" font-size="64" font-weight="700" fill="${SUN}" letter-spacing="12">TYRES</text>
</svg>`;

// The classroom's banner round the board: long and low.
const banner = `
<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="384" viewBox="0 0 2048 384">
  <rect width="2048" height="384" fill="${DEEP}"/>
  <rect x="0" y="0" width="2048" height="14" fill="${SUN}"/>
  <rect x="0" y="370" width="2048" height="14" fill="${SUN}"/>
  ${tyre(220, 192, 130)}
  <text x="420" y="225" font-family="${FONT}" font-size="128" font-weight="800" fill="#ffffff" letter-spacing="2">SAVANNA TYRES</text>
  <text x="1440" y="222" font-family="${FONT}" font-size="48" font-weight="500" fill="#e8f3ec">Grip for every Kenyan road</text>
  ${tyre(1880, 192, 110)}
</svg>`;

async function draw(svg: string, file: string, lossless = false) {
  const info = await sharp(Buffer.from(svg))
    .webp(lossless ? { nearLossless: true, quality: 60 } : { quality: 86 })
    .toFile(join(OUT, file));
  console.log(`${file}: ${info.width} x ${info.height}, ${info.size} bytes`);
}

await draw(billboard, "billboard.webp");
await draw(shopBoard, "shop-board.webp");
await draw(logo, "logo.webp", true);
await draw(topBoard, "top-board.webp");
await draw(banner, "banner.webp");
