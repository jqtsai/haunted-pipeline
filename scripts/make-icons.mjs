// Generates public/icons/icon-192.png, icon-512.png and icon.svg (a ghost on the page background).
// Run once: node scripts/make-icons.mjs. The output is committed. Pure Node (zlib), no dependencies.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
const BG = [0x12, 0x09, 0x1a], GHOST = [0xe8, 0xe4, 0xff], EYE = [0x4a, 0x24, 0x68], ORANGE = [0xff, 0x8a, 0x1f];
// Shape in a 100x100 box.
function color(x, y) {
  const inRound = (() => { const r = 18, cx = Math.min(Math.max(x, r), 100 - r), cy = Math.min(Math.max(y, r), 100 - r); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; })();
  if (!inRound) return null;
  const head = (x - 50) ** 2 + (y - 46) ** 2 <= 26 ** 2;
  const body = x >= 24 && x <= 76 && y >= 46 && y <= 74 + 5 * Math.sin(((x - 24) / 52) * Math.PI * 6);
  if ((x - 41) ** 2 + (y - 44) ** 2 <= 4.5 ** 2 || (x - 59) ** 2 + (y - 44) ** 2 <= 4.5 ** 2) return head ? EYE : BG;
  if (head || body) return GHOST;
  if (y >= 90 && y <= 94 && x >= 20 && x <= 80) return ORANGE;
  return BG;
}
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const S = 3; // supersampling
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = color(((px + (sx + 0.5) / S) / size) * 100, ((py + (sy + 0.5) / S) / size) * 100);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
      }
      const n = S * S, o = py * (size * 4 + 1) + 1 + px * 4, cov = a / 255 || 1;
      raw[o] = Math.round(r / cov); raw[o + 1] = Math.round(g / cov); raw[o + 2] = Math.round(b / cov); raw[o + 3] = Math.round(a / n);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="${hex(BG)}"/><path d="M24 46a26 26 0 0 1 52 0v28q-6.5 8 -13 0t-13 0t-13 0t-13 0z" fill="${hex(GHOST)}"/><circle cx="41" cy="44" r="4.5" fill="${hex(EYE)}"/><circle cx="59" cy="44" r="4.5" fill="${hex(EYE)}"/><rect x="20" y="90" width="60" height="4" fill="${hex(ORANGE)}"/></svg>\n`;
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192));
writeFileSync('public/icons/icon-512.png', png(512));
writeFileSync('public/icons/icon.svg', svg);
