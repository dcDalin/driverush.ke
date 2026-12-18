/**
 * Radiance RGBE (`.hdr`) read, resample and write, for the lesson skies
 * (`scripts/build-lesson-world.mjs`). The skies only light the scenes
 * (`<Environment files>`), which drei prefilters to a 256 px PMREM, so a
 * 1k or 2k HDR is wasted bytes: `shrinkRgbe` area-averages one down in
 * linear light and writes it back as run-length RGBE, which three's loader
 * reads as before.
 */

/** @typedef {{ width: number; height: number; data: Float32Array }} Hdr */

/**
 * @param {Uint8Array} buf
 * @returns {Hdr}
 */
export function readRgbe(buf) {
  let pos = 0;
  const line = () => {
    let s = "";
    while (pos < buf.length && buf[pos] !== 0x0a) {
      s += String.fromCharCode(buf[pos] ?? 0);
      pos += 1;
    }
    pos += 1;
    return s;
  };
  if (!line().startsWith("#?")) throw new Error("not a Radiance HDR");
  for (let l = line(); l !== ""; l = line()) {
    if (l.startsWith("FORMAT=") && l !== "FORMAT=32-bit_rle_rgbe") {
      throw new Error(`unsupported HDR ${l}`);
    }
    if (pos >= buf.length) throw new Error("HDR header has no end");
  }
  const size = /^-Y (\d+) \+X (\d+)$/.exec(line());
  if (!size) throw new Error("unsupported HDR orientation");
  const height = Number(size[1]);
  const width = Number(size[2]);
  const data = new Float32Array(width * height * 3);
  const scan = new Uint8Array(width * 4);
  for (let y = 0; y < height; y += 1) {
    const rle =
      width >= 8 &&
      width < 0x8000 &&
      buf[pos] === 2 &&
      buf[pos + 1] === 2 &&
      ((buf[pos + 2] ?? 0) & 0x80) === 0;
    if (rle) {
      if ((((buf[pos + 2] ?? 0) << 8) | (buf[pos + 3] ?? 0)) !== width) {
        throw new Error("HDR scanline width mismatch");
      }
      pos += 4;
      for (let c = 0; c < 4; c += 1) {
        let x = 0;
        while (x < width) {
          let count = buf[pos] ?? 0;
          pos += 1;
          if (count > 128) {
            count -= 128;
            const value = buf[pos] ?? 0;
            pos += 1;
            for (let i = 0; i < count; i += 1) scan[(x + i) * 4 + c] = value;
          } else {
            for (let i = 0; i < count; i += 1) {
              scan[(x + i) * 4 + c] = buf[pos + i] ?? 0;
            }
            pos += count;
          }
          x += count;
        }
      }
    } else {
      scan.set(buf.subarray(pos, pos + width * 4));
      pos += width * 4;
    }
    for (let x = 0; x < width; x += 1) {
      const e = scan[x * 4 + 3] ?? 0;
      const f = e === 0 ? 0 : 2 ** (e - 136);
      const o = (y * width + x) * 3;
      data[o] = (scan[x * 4] ?? 0) * f;
      data[o + 1] = (scan[x * 4 + 1] ?? 0) * f;
      data[o + 2] = (scan[x * 4 + 2] ?? 0) * f;
    }
  }
  return { width, height, data };
}

/**
 * Area-average to `width` x `height` (each output pixel the mean of the
 * input area it covers, partial pixels weighted), in linear light.
 *
 * @param {Hdr} hdr
 * @param {number} width
 * @param {number} height
 * @returns {Hdr}
 */
export function resizeHdr(hdr, width, height) {
  /** Per output index: the input pixels it covers and their weights. */
  const spans = (from, to) => {
    const scale = from / to;
    return Array.from({ length: to }, (_, i) => {
      const a = i * scale;
      const b = a + scale;
      const taps = [];
      for (let j = Math.floor(a); j < Math.ceil(b) && j < from; j += 1) {
        const w = Math.min(b, j + 1) - Math.max(a, j);
        if (w > 0) taps.push([j, w / scale]);
      }
      return taps;
    });
  };
  const xs = spans(hdr.width, width);
  const ys = spans(hdr.height, height);
  const data = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (const [sy, wy] of ys[y] ?? []) {
        for (const [sx, wx] of xs[x] ?? []) {
          const w = wx * wy;
          const o = (sy * hdr.width + sx) * 3;
          r += (hdr.data[o] ?? 0) * w;
          g += (hdr.data[o + 1] ?? 0) * w;
          b += (hdr.data[o + 2] ?? 0) * w;
        }
      }
      const o = (y * width + x) * 3;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
    }
  }
  return { width, height, data };
}

/**
 * @param {Hdr} hdr
 * @returns {Buffer}
 */
export function writeRgbe({ width, height, data }) {
  const header = Buffer.from(
    `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`,
    "latin1",
  );
  const parts = [header];
  const scan = new Uint8Array(width * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 3;
      const r = data[o] ?? 0;
      const g = data[o + 1] ?? 0;
      const b = data[o + 2] ?? 0;
      const v = Math.max(r, g, b);
      if (v < 1e-32) {
        scan.fill(0, x * 4, x * 4 + 4);
        continue;
      }
      // frexp: v = m * 2^e with m in [0.5, 1).
      let e = Math.ceil(Math.log2(v));
      if (v / 2 ** e >= 1) e += 1;
      if (v / 2 ** e < 0.5) e -= 1;
      const scale = 256 / 2 ** e;
      scan[x * 4] = Math.min(255, Math.floor(r * scale));
      scan[x * 4 + 1] = Math.min(255, Math.floor(g * scale));
      scan[x * 4 + 2] = Math.min(255, Math.floor(b * scale));
      scan[x * 4 + 3] = Math.max(0, Math.min(255, e + 128));
    }
    parts.push(rleScanline(scan, width));
  }
  return Buffer.concat(parts);
}

/** One scanline in the new run-length form: four channel planes. */
function rleScanline(scan, width) {
  const out = [2, 2, width >> 8, width & 0xff];
  for (let c = 0; c < 4; c += 1) {
    const plane = Array.from({ length: width }, (_, x) => scan[x * 4 + c]);
    let x = 0;
    while (x < width) {
      // A run of 3 or more of the same byte is worth a run code.
      let run = 1;
      while (x + run < width && run < 127 && plane[x + run] === plane[x]) {
        run += 1;
      }
      if (run >= 3) {
        out.push(128 + run, plane[x]);
        x += run;
        continue;
      }
      // Literal bytes up to the next run of 3 (or 128 bytes).
      let end = x;
      while (
        end < width &&
        end - x < 128 &&
        !(
          end + 2 < width &&
          plane[end] === plane[end + 1] &&
          plane[end] === plane[end + 2]
        )
      ) {
        end += 1;
      }
      out.push(end - x, ...plane.slice(x, end));
      x = end;
    }
  }
  return Buffer.from(out);
}

/** The sky size the scenes need: drei's PMREM is 256 px wide. */
export const SKY_SIZE = { width: 256, height: 128 };

/**
 * @param {Uint8Array} buf a Radiance HDR
 * @returns {Buffer} the same sky at `SKY_SIZE`, run-length RGBE
 */
export function shrinkRgbe(buf) {
  return writeRgbe(resizeHdr(readRgbe(buf), SKY_SIZE.width, SKY_SIZE.height));
}
