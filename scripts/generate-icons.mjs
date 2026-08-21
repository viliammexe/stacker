/**
 * Generates the PWA icons in public/icons/.
 *
 * Hand-rolled rasteriser + PNG encoder so the build has no image dependency
 * (sharp/canvas both pull native binaries that do not belong in a Workers
 * project). Re-run with `node scripts/generate-icons.mjs` after changing the
 * mark below.
 *
 * The mark: three ascending bars — a stack that grows — on a near-black field.
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const BG = [10, 10, 10];
const BAR = [250, 250, 250];
const ACCENT = [74, 222, 128]; // the "positive" green from globals.css

/** Bars as fractions of the content box: [x, width, height] with y anchored to the baseline. */
const BARS = [
  { x: 0.0, w: 0.26, h: 0.42, color: BAR },
  { x: 0.37, w: 0.26, h: 0.68, color: BAR },
  { x: 0.74, w: 0.26, h: 1.0, color: ACCENT },
];

function crc32(buf) {
  let c;
  const table = crc32.table ?? (crc32.table = buildCrcTable());
  c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildCrcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeAndData = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([len, typeAndData, crc]);
}

/** Encode an RGB pixel buffer (size*size*3) as a PNG. */
function encodePng(size, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // no interlace

  // Each scanline is prefixed with a filter-type byte (0 = None).
  const stride = size * 3;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * @param size    output edge length in px
 * @param inset   fraction of the canvas left as padding around the mark.
 *                Maskable icons need ~20% so nothing is clipped by the
 *                platform's mask; regular icons can sit tighter.
 */
function render(size, inset) {
  const px = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    px[i * 3] = BG[0];
    px[i * 3 + 1] = BG[1];
    px[i * 3 + 2] = BG[2];
  }

  const box = size * (1 - inset * 2);
  const originX = size * inset;
  const baseline = size * inset + box; // bars grow upward from here
  const radius = Math.max(1, Math.round(box * 0.045));

  for (const bar of BARS) {
    const x0 = Math.round(originX + bar.x * box);
    const x1 = Math.round(originX + (bar.x + bar.w) * box);
    const y1 = Math.round(baseline);
    const y0 = Math.round(baseline - bar.h * box);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        // Round only the top corners, so the bars read as a rising stack.
        const dxLeft = x - x0;
        const dxRight = x1 - 1 - x;
        const dyTop = y - y0;
        if (dyTop < radius) {
          const dx = Math.min(dxLeft, dxRight);
          if (dx < radius) {
            const ddx = radius - dx;
            const ddy = radius - dyTop;
            if (ddx * ddx + ddy * ddy > radius * radius) continue;
          }
        }
        const i = (y * size + x) * 3;
        px[i] = bar.color[0];
        px[i + 1] = bar.color[1];
        px[i + 2] = bar.color[2];
      }
    }
  }

  return encodePng(size, px);
}

mkdirSync(OUT_DIR, { recursive: true });

const outputs = [
  ["icon-192.png", 192, 0.2],
  ["icon-512.png", 512, 0.2],
  // Maskable: platform masks can crop to a circle inscribed in the middle 80%.
  ["icon-maskable-512.png", 512, 0.28],
  ["apple-touch-icon.png", 180, 0.2],
];

for (const [name, size, inset] of outputs) {
  writeFileSync(join(OUT_DIR, name), render(size, inset));
  console.log(`wrote public/icons/${name} (${size}×${size})`);
}
