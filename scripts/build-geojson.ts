// ソウル市「主要121か所 領域」shapefile（WGS84）→ public/data/areas.geojson
// 使い方: node scripts/build-geojson.ts "<.shpと.dbfがあるフォルダ>"
// 依存パッケージなし。座標は小数5桁に丸め、Douglas–Peucker で軽く間引く。

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AREA_BY_CODE } from '../shared/areas.ts';

type Pt = [number, number];

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/build-geojson.ts <shapefile-folder>');
  process.exit(1);
}
const files = readdirSync(dir);
const shpName = files.find((f) => f.toLowerCase().endsWith('.shp'));
const dbfName = files.find((f) => f.toLowerCase().endsWith('.dbf'));
if (!shpName || !dbfName) throw new Error('.shp / .dbf not found');

// ---- DBF ----
function readDbf(buf: Buffer): Record<string, string>[] {
  const n = buf.readInt32LE(4);
  const headerLen = buf.readInt16LE(8);
  const recLen = buf.readInt16LE(10);
  const fields: { name: string; len: number }[] = [];
  for (let off = 32; buf[off] !== 0x0d; off += 32) {
    const name = buf.subarray(off, off + 11).toString('latin1').replace(/\0.*$/, '');
    fields.push({ name, len: buf[off + 16] });
  }
  const rows: Record<string, string>[] = [];
  for (let i = 0; i < n; i++) {
    let off = headerLen + i * recLen + 1;
    const row: Record<string, string> = {};
    for (const f of fields) {
      row[f.name] = buf.subarray(off, off + f.len).toString('utf8').replace(/\0/g, '').trim();
      off += f.len;
    }
    rows.push(row);
  }
  return rows;
}

// ---- SHP (Polygon = 5) ----
function readShp(buf: Buffer): Pt[][][] {
  const out: Pt[][][] = [];
  let off = 100;
  while (off < buf.length) {
    const contentLen = buf.readInt32BE(off + 4) * 2;
    const c = off + 8;
    const type = buf.readInt32LE(c);
    const rings: Pt[][] = [];
    if (type === 5 || type === 15 || type === 25) {
      const numParts = buf.readInt32LE(c + 36);
      const numPoints = buf.readInt32LE(c + 40);
      const parts: number[] = [];
      for (let p = 0; p < numParts; p++) parts.push(buf.readInt32LE(c + 44 + p * 4));
      const ptsOff = c + 44 + numParts * 4;
      for (let p = 0; p < numParts; p++) {
        const start = parts[p];
        const end = p + 1 < numParts ? parts[p + 1] : numPoints;
        const ring: Pt[] = [];
        for (let k = start; k < end; k++) {
          ring.push([buf.readDoubleLE(ptsOff + k * 16), buf.readDoubleLE(ptsOff + k * 16 + 8)]);
        }
        rings.push(ring);
      }
    }
    out.push(rings);
    off = c + contentLen;
  }
  return out;
}

function signedArea(r: Pt[]): number {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return s / 2; // >0: 時計回り
}

function perpDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  if (len === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(pts[i], pts[s], pts[e]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const res = pts.filter((_, i) => keep[i]);
  return res.length >= 4 ? res : pts;
}

const round = (n: number) => Math.round(n * 1e5) / 1e5;

const dbf = readDbf(readFileSync(join(dir, dbfName)));
const shp = readShp(readFileSync(join(dir, shpName)));
if (dbf.length !== shp.length) throw new Error(`record mismatch dbf=${dbf.length} shp=${shp.length}`);

const features = dbf.map((row, i) => {
  const code = row.AREA_CD;
  const meta = AREA_BY_CODE[code];
  if (!meta) console.warn(`! 日本語名が未登録: ${code} ${row.AREA_NM}`);
  // 時計回り = 外周、反時計回り = 穴
  const polys: Pt[][][] = [];
  let bestArea = 0;
  let labelRing: Pt[] = [];
  for (const ring of shp[i]) {
    const simp = simplify(ring, 0.00002).map(([x, y]) => [round(x), round(y)] as Pt);
    const a = signedArea(ring);
    if (a >= 0 || polys.length === 0) {
      polys.push([simp]);
      if (Math.abs(a) > bestArea) {
        bestArea = Math.abs(a);
        labelRing = ring;
      }
    } else {
      polys[polys.length - 1].push(simp);
    }
  }
  // ラベル位置: 最大外周の重心
  let cx = 0;
  let cy = 0;
  let A = 0;
  for (let k = 0, j = labelRing.length - 1; k < labelRing.length; j = k++) {
    const f = labelRing[j][0] * labelRing[k][1] - labelRing[k][0] * labelRing[j][1];
    cx += (labelRing[j][0] + labelRing[k][0]) * f;
    cy += (labelRing[j][1] + labelRing[k][1]) * f;
    A += f;
  }
  const center: Pt = A !== 0 ? [round(cx / (3 * A)), round(cy / (3 * A))] : labelRing[0];
  return {
    type: 'Feature' as const,
    id: i,
    properties: { code, cx: center[0], cy: center[1] },
    geometry:
      polys.length === 1
        ? { type: 'Polygon' as const, coordinates: polys[0] }
        : { type: 'MultiPolygon' as const, coordinates: polys },
  };
});

mkdirSync('public/data', { recursive: true });
const json = JSON.stringify({ type: 'FeatureCollection', features });
writeFileSync('public/data/areas.geojson', json);
console.log(`✓ public/data/areas.geojson  features=${features.length}  size=${(json.length / 1024).toFixed(0)}KB`);
