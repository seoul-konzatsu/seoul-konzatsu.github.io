// トイレのデータを作る（1 日 1 回。.github/workflows/toilets.yml から。外部パッケージなし）。
//
// 1. ソウル市「서울시 공중화장실 위치정보」（OA-22586, Open API mgisToiletPoi）を全件取得
// 2. ソウル交通公社「역사공중화장실정보」（OA-22501, data/metro-toilets.csv。元は EUC-KR の CSV を UTF-8 に変換）
// 3. ソウル交通公社「역명다국어표기」（公共データポータル 15044232, data/metro-station-names.csv）の公式の日本語の駅名
// 3. 検査: 座標なし・ソウル市の外の座標・重複を外す。駅のトイレは 2 の方を使う（改札の内外・出口が分かるため）
// 4. data/toilets.json の形（shared/toilets.ts）で書き出し、検査の数字を表示する
//
// 使い方: node --env-file=.env scripts/collect-toilets.ts out/toilets.json
//   RAW_IN=path を付けると API の代わりにその JSON（API の row 配列）を読む（ローカル確認用）
// 認証キー（SEOUL_API_KEY）は表示しない・出力に入れない。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { distanceM, inSeoul, parseHours, TOILET_KINDS, type Toilet, type ToiletData } from '../shared/toilets.ts';

const out = process.argv[2];
if (!out) throw new Error('出力先を指定してください');
const key = process.env.SEOUL_API_KEY ?? '';
const SERVICE = 'mgisToiletPoi';
/** これより少なければ取得の失敗とみなして書き出さない（2026-12 時点で 4,547 件） */
const MIN_ROWS = 4000;

const hide = (s: string) => (key ? s.split(key).join('***') : s);

async function fetchAll(): Promise<any[]> {
  if (process.env.RAW_IN) return JSON.parse(readFileSync(process.env.RAW_IN, 'utf8'));
  if (!key) throw new Error('NO_KEY: SEOUL_API_KEY がありません');
  const rows: any[] = [];
  let total = Infinity;
  for (let s = 1; s <= total; s += 1000) {
    const url = `http://openapi.seoul.go.kr:8088/${key}/json/${SERVICE}/${s}/${s + 999}/`;
    let body: any;
    for (let i = 1; ; i++) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
        body = await res.json();
        break;
      } catch (e) {
        if (i >= 3) throw new Error(hide(`取得に失敗しました (${s}〜): ${e}`));
        await new Promise((r) => setTimeout(r, 5000 * i));
      }
    }
    const b = body?.[SERVICE];
    if (!b) throw new Error(hide(`API エラー: ${JSON.stringify(body?.RESULT ?? body).slice(0, 200)}`));
    total = Number(b.list_total_count);
    rows.push(...b.row);
  }
  return rows;
}

const clean = (s: unknown) => String(s ?? '').trim();

/** 交通公社の CSV（UTF-8・36 列。カンマを含むセルは無い。引用符はあっても使う列には無い） */
function readMetro(): { rows: Record<string, string>[]; blank: number } {
  const text = readFileSync(new URL('../data/metro-toilets.csv', import.meta.url), 'utf8');
  const lines = text.split(/\r?\n/).filter((l) => l.length);
  const head = lines[0].split(',').map((h) => h.trim());
  let blank = 0;
  const rows: Record<string, string>[] = [];
  for (const l of lines.slice(1)) {
    const cells = l.split(',').map((c) => c.trim());
    // 空行・列の位置がずれた断片（駅名なし）は飛ばす（元の CSV の末尾に 253 行ある）
    if (!cells[4]) {
      blank++;
      continue;
    }
    rows.push(Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ''])));
  }
  return { rows, blank };
}

/**
 * 公式の日本語の駅名。「한글」の括弧書き（例 왕십리(성동구청)）と末尾の 역 を外した名前で引く。
 * 同じ名前で路線によって表記が違う駅（약수: 3号線 ヤクス / 6号線 ヤッス）は路線で選ぶ。
 * 見つからない駅は付けない（推測で訳さない）。
 */
function readStationNames(): (name: string, line: string) => string | undefined {
  const text = readFileSync(new URL('../data/metro-station-names.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.length);
  const head = lines[0].split(',').map((h) => h.trim());
  const iLine = head.indexOf('호선');
  const iKo = head.indexOf('한글');
  const iJa = head.indexOf('일본어');
  if (iLine < 0 || iKo < 0 || iJa < 0) throw new Error('metro-station-names.csv の列が想定と違います');
  const byLine = new Map<string, string>();
  const byName = new Map<string, Set<string>>();
  for (const l of lines.slice(1)) {
    const c = l.split(',').map((x) => x.trim());
    const ko = normStation(c[iKo] ?? '');
    const ja = c[iJa] ?? '';
    if (!ko || !ja) continue;
    byLine.set(`${c[iLine]}|${ko}`, ja);
    if (!byName.has(ko)) byName.set(ko, new Set());
    byName.get(ko)!.add(ja);
  }
  return (name, line) => {
    const ko = normStation(name);
    const hit = byLine.get(`${line}|${ko}`);
    if (hit) return hit;
    const s = byName.get(ko);
    return s && s.size === 1 ? [...s][0] : undefined;
  };
}
const normStation = (s: string) => s.replace(/\(.*?\)/g, '').trim().replace(/역$/, '');

const raw = await fetchAll();
const stat: Record<string, number> = { apiRows: raw.length };
if (raw.length < MIN_ROWS) throw new Error(`件数が少なすぎます: ${raw.length}`);

// --- 1. ソウル市の公衆トイレ
const pub: (Toilet & { kind: string; key: string })[] = [];
let noCoord = 0;
let outside = 0;
let dup = 0;
const seen = new Set<string>();
for (const r of raw) {
  const la = Number(r.COORD_Y);
  const lo = Number(r.COORD_X);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || !la || !lo) {
    noCoord++;
    continue;
  }
  if (!inSeoul(la, lo)) {
    outside++;
    continue;
  }
  const n = clean(r.CONTS_NAME) || clean(r.ADDR_NEW) || clean(r.ADDR_OLD);
  // 重複: 同じ名前で、座標がほぼ同じ（小数 5 桁 ≒ 1m）
  const k = `${n}|${la.toFixed(5)}|${lo.toFixed(5)}`;
  if (seen.has(k)) {
    dup++;
    continue;
  }
  seen.add(k);
  const t: Toilet & { kind: string; key: string } = { n, la: +la.toFixed(6), lo: +lo.toFixed(6), g: clean(r.GU_NAME), h: parseHours(r.VALUE_02), kind: clean(r.VALUE_08), key: k };
  if (clean(r.VALUE_05).replace(/\|/g, '')) t.acc = true;
  const kind = TOILET_KINDS[clean(r.VALUE_08).replace(/\|/g, '').trim() as keyof typeof TOILET_KINDS];
  if (kind) t.k = kind;
  if (clean(r.VALUE_01).replace(/\|/g, '').trim() === '민간개방') t.pv = true;
  pub.push(t);
}
Object.assign(stat, { noCoord, outside, dup, pubKept: pub.length });

// --- 2. 交通公社の駅のトイレ
const metro = readMetro();
const jaName = readStationNames();
let stJa = 0;
const stNoJa = new Set<string>();
const st: Toilet[] = [];
let stNoCoord = 0;
for (const r of metro.rows) {
  const la = Number(r['위도']);
  const lo = Number(r['경도']);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || !inSeoul(la, lo)) {
    stNoCoord++;
    continue;
  }
  const gateRaw = r['게이트 내외 구분'];
  const gate = gateRaw === '내부' ? 'in' : gateRaw === '외부' ? 'out' : undefined;
  const underground = r['지상 또는 지하 구분'] === '지하';
  const fl = r['역층'];
  const floor = /^\d+$/.test(fl) ? `${underground ? 'B' : ''}${fl}` : undefined;
  const ex = r['(근접) 출입구 번호'];
  const exit = /^\d+(-\d+)?$/.test(ex) ? ex : undefined;
  const accN = ['남성용-장애인용대변기수', '여성용-장애인용대변기수'].reduce((a, h) => a + (Number(r[h]) || 0), 0);
  const gu = (/서울특별시\s+(\S+구)/.exec(r['소재지지번주소'] || r['소재지도로명주소']) ?? [])[1] ?? '';
  const t: Toilet = {
    n: `${r['역명']}역`,
    la: +la.toFixed(6),
    lo: +lo.toFixed(6),
    g: gu,
    h: parseHours(r['개방시간']),
    st: { line: r['운영노선명'], ...(gate && { gate }), ...(floor && { floor }), ...(exit && { exit }) },
  };
  if (accN > 0) t.acc = true;
  const ja = jaName(r['역명'], r['운영노선명']);
  if (ja) {
    t.st!.ja = ja;
    stJa++;
  } else stNoJa.add(r['역명']);
  st.push(t);
}
Object.assign(stat, { metroRows: metro.rows.length, metroBlankLines: metro.blank, metroNoCoord: stNoCoord, metroKept: st.length, stationJa: stJa, stationNoJa: stNoJa.size });
if (stNoJa.size) console.log('日本語の駅名が見つからない駅（韓国語のまま）:', [...stNoJa].join(', '));

// --- 3. 公衆トイレのうち「지하철」で、交通公社の駅トイレから 100m 以内のものは同じトイレとみなして外す
let overlap = 0;
const pubFinal = pub.filter((p) => {
  if (p.kind !== '지하철|' && p.kind !== '지하철') return true;
  const near = st.some((s) => distanceM(p, s) <= 100);
  if (near) overlap++;
  return !near;
});
stat.subwayOverlapRemoved = overlap;

const items: Toilet[] = [...pubFinal.map(({ kind: _k, key: _key, ...t }) => t), ...st];
const hours = { all: 0, range: 0, weekday: 0, unknown: 0 };
for (const t of items) {
  if (t.h.t === 'all') hours.all++;
  else if (t.h.t === 'unknown') hours.unknown++;
  else if (t.h.wd) hours.weekday++;
  else hours.range++;
}
const data: ToiletData = { updatedAt: new Date().toISOString(), items };
const json = JSON.stringify(data);
if (key && json.includes(key)) throw new Error('認証キーが出力に含まれています');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, json);
console.log(JSON.stringify({ ...stat, total: items.length, hours, bytes: json.length }, null, 2));
