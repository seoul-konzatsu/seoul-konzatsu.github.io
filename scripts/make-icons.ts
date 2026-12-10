// アプリアイコン（ミントの角丸四角に3本の棒）を依存なしで PNG / SVG 生成する
// 使い方: node scripts/make-icons.ts
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const MINT: [number, number, number] = [0x23, 0x93, 0x6f];
const IVORY: [number, number, number] = [0xf7, 0xf7, 0xf2];

// 0..1 の正規化座標で図形を定義（maskable 用に中央 60% に収める）
const BARS = [
  { x: 0.3, w: 0.1, h: 0.2 },
  { x: 0.45, w: 0.1, h: 0.32 },
  { x: 0.6, w: 0.1, h: 0.44 },
];
const BASE = 0.7;

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function inRoundRect(px: number, py: number, x: number, y: number, w: number, h: number, r: number) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function png(size: number, rounded: boolean): Buffer {
  const S = 4; // スーパーサンプリング
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let bg = 0;
      let fg = 0;
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const u = (x + (sx + 0.5) / S) / size;
          const v = (y + (sy + 0.5) / S) / size;
          const inBg = rounded ? inRoundRect(u, v, 0, 0, 1, 1, 0.22) : true;
          if (!inBg) continue;
          bg++;
          if (BARS.some((b) => inRoundRect(u, v, b.x, BASE - b.h, b.w, b.h, 0.025))) fg++;
        }
      const n = S * S;
      const a = bg / n;
      const f = bg ? fg / bg : 0;
      const o = y * (size * 4 + 1) + 1 + x * 4;
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round(MINT[c] * (1 - f) + IVORY[c] * f);
      raw[o + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192, false));
writeFileSync('public/icons/icon-512.png', png(512, false));
writeFileSync('public/icons/apple-touch-icon.png', png(180, false));
const bars = BARS.map(
  (b) => `<rect x="${b.x * 100}" y="${(BASE - b.h) * 100}" width="${b.w * 100}" height="${b.h * 100}" rx="2.5" fill="#F7F7F2"/>`,
).join('');
writeFileSync(
  'public/icons/icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#23936F"/>${bars}</svg>`,
);
console.log('✓ public/icons/*');
