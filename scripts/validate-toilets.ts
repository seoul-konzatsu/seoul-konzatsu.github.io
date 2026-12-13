// 配信前のトイレのデータの検査（round.yml の build から）。おかしければ失敗させる
import { readFileSync } from 'node:fs';
import { inSeoul, type ToiletData } from '../shared/toilets.ts';

const file = process.argv[2];
const d = JSON.parse(readFileSync(file, 'utf8')) as ToiletData;
const errs: string[] = [];
if (!Array.isArray(d.items) || d.items.length < 4000) errs.push(`件数が少ない: ${d.items?.length}`);
if (!d.updatedAt || Number.isNaN(Date.parse(d.updatedAt))) errs.push('updatedAt がない');
const bad = (d.items ?? []).filter((t) => !t.n || !inSeoul(t.la, t.lo) || !t.h);
if (bad.length) errs.push(`不正な行 ${bad.length} 件`);
const raw = readFileSync(file, 'utf8');
if (/openapi\.seoul\.go\.kr/.test(raw)) errs.push('API の URL が含まれている');
if (errs.length) {
  console.error(`::error::toilets.json: ${errs.join(' / ')}`);
  process.exit(1);
}
console.log(`toilets.json OK: ${d.items.length} 件（${d.updatedAt}）`);
