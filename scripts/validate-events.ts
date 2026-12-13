// 配信前の「このエリアの予定」データの検査（round.yml の build から）。おかしければ失敗させる
import { readFileSync } from 'node:fs';
import { AREA_BY_CODE } from '../shared/areas.ts';
import type { EventsData } from '../shared/events.ts';

const file = process.argv[2];
const raw = readFileSync(file, 'utf8');
const d = JSON.parse(raw) as EventsData;
const errs: string[] = [];
const isTime = (s: unknown) => typeof s === 'string' && !Number.isNaN(Date.parse(s));
const okAreas = (a: unknown) => Array.isArray(a) && a.length > 0 && a.every((c) => AREA_BY_CODE[c]);
if (d.v !== 1 || !Array.isArray(d.controls) || !Array.isArray(d.events)) errs.push('形がおかしい');
if (d.controlsAt !== null && !isTime(d.controlsAt)) errs.push('controlsAt');
if (d.cultureAt !== null && !isTime(d.cultureAt)) errs.push('cultureAt');
const badC = (d.controls ?? []).filter((c) => !isTime(c.s) || !isTime(c.e) || !c.ko || !okAreas(c.a));
const badE = (d.events ?? []).filter(
  (e) => !e.t || !/^\d{4}-\d{2}-\d{2}$/.test(e.s) || !/^\d{4}-\d{2}-\d{2}$/.test(e.e) || !/^https:\/\/culture\.seoul\.go\.kr\//.test(e.url) || !okAreas(e.a),
);
if (badC.length) errs.push(`交通規制の不正な行 ${badC.length} 件`);
if (badE.length) errs.push(`イベントの不正な行 ${badE.length} 件`);
if (/openapi\.seoul\.go\.kr|deepl\.com/.test(raw)) errs.push('API の URL が含まれている');
if (errs.length) {
  console.error(`::error::events.json: ${errs.join(' / ')}`);
  process.exit(1);
}
console.log(`events.json OK: 交通規制 ${d.controls.length} 件（${d.controlsAt}）、イベント ${d.events.length} 件（${d.cultureAt}）、翻訳 ${d.mt ?? 'なし'}`);
