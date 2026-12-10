// 配信する latest.json の形式検査。1 件でもエラーがあれば配信しない。
import { AREA_CODES } from './areas.ts';

const LEVELS = new Set([0, 1, 2, 3]);
const isIso = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isCount = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function validateSnapshot(s: any): string[] {
  const err: string[] = [];
  if (!s || typeof s !== 'object') return ['root: object ではない'];
  if (s.v !== 2) err.push(`v: 2 ではない (${s.v})`);
  if (!isIso(s.updatedAt)) err.push('updatedAt: 日時ではない');
  if (!Array.isArray(s.failed) || s.failed.some((c: unknown) => typeof c !== 'string')) err.push('failed: 文字列の配列ではない');
  if (!Array.isArray(s.areas)) return [...err, 'areas: 配列ではない'];
  if (s.areas.length === 0) err.push('areas: 0 件');

  const known = new Set(AREA_CODES);
  const seen = new Set<string>();
  for (const [i, a] of s.areas.entries()) {
    const p = `areas[${i}]${a?.code ? ` ${a.code}` : ''}`;
    if (!known.has(a?.code)) err.push(`${p}: 不明なコード`);
    if (seen.has(a?.code)) err.push(`${p}: コード重複`);
    seen.add(a?.code);
    if (!LEVELS.has(a?.lvl)) err.push(`${p}: lvl が 0〜3 ではない (${a?.lvl})`);
    if (!isCount(a?.min) || !isCount(a?.max) || a.min > a.max) err.push(`${p}: min/max が不正`);
    if (!isIso(a?.t)) err.push(`${p}: t が日時ではない`);
    if (!isIso(a?.at)) err.push(`${p}: at が日時ではない`);
    if (a?.stale !== undefined && a.stale !== true) err.push(`${p}: stale が true 以外`);
    if (!Array.isArray(a?.fc) || a.fc.length > 24) {
      err.push(`${p}: fc が配列ではない / 多すぎる`);
      continue;
    }
    for (const [j, f] of a.fc.entries()) {
      if (!isIso(f?.t) || !LEVELS.has(f?.lvl) || !isCount(f?.min) || !isCount(f?.max) || f.min > f.max) err.push(`${p}.fc[${j}]: 不正`);
    }
  }
  return err;
}
