// トイレのデータを作る（1 日 1 回。.github/workflows/toilets.yml から。外部パッケージなし）。
//
// 1. ソウル市「서울시 공중화장실 위치정보」（OA-22586, Open API mgisToiletPoi）を全件取得
// 2. ソウル交通公社「역사공중화장실정보」（OA-22501, data/metro-toilets.csv。元は EUC-KR の CSV を UTF-8 に変換）
// 3. ソウル交通公社「역명다국어표기」（公共データポータル 15044232, data/metro-station-names.csv）の公式の日本語の駅名
// 4. ソウル市「서울시 역사마스터 정보」（OA-21232, Open API subwayStationMaster）の駅の座標（2 の CSV の座標は使わない）
// 5. 検査: 座標なし・ソウル市の外の座標・重複を外す。駅のトイレは 2 の方を使う（改札の内外・出口が分かるため）
// 6. data/toilets.json の形（shared/toilets.ts）で書き出し、検査の数字を表示する
//
// 使い方: node --env-file=.env scripts/collect-toilets.ts out/toilets.json
//   RAW_IN=path / STATION_MASTER_IN=path を付けると API の代わりにその JSON（API の row 配列）を読む（ローカル確認用）
// 認証キー（SEOUL_API_KEY）は表示しない・出力に入れない。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { distanceM, inSeoul, parseHours, TOILET_KINDS, type Toilet, type ToiletData } from '../shared/toilets.ts';

const out = process.argv[2];
if (!out) throw new Error('出力先を指定してください');
const key = process.env.SEOUL_API_KEY ?? '';
/** これより少なければ取得の失敗とみなして書き出さない（2026-12 時点で 4,547 件） */
const MIN_ROWS = 4000;

const hide = (s: string) => (key ? s.split(key).join('***') : s);

/** ソウル市 Open API のサービスを全件取る（1,000 件ずつ）。localFile を指定するとその JSON（row 配列）を読む */
async function fetchAll(SERVICE: string, localFile?: string): Promise<any[]> {
  if (localFile) return JSON.parse(readFileSync(localFile, 'utf8'));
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
/**
 * 日本でふだん使う漢字（JIS 第1水準 2,965 字）。Shift_JIS の 0x889F〜0x9872 をデコードして作る。
 * 駅名の漢字にこれ以外（旧字体の 廳・驛・國 など、ハングル混じり）があれば漢字は出さずカタカナだけにする。
 */
const JIS_LEVEL1 = (() => {
  const dec = new TextDecoder('shift_jis');
  const set = new Set<string>();
  for (let a = 0x88; a <= 0x98; a++)
    for (let b = 0x40; b <= 0xfc; b++) {
      const code = a * 256 + b;
      if (b === 0x7f || code < 0x889f || code > 0x9872) continue;
      const c = dec.decode(new Uint8Array([a, b]));
      if (c.length === 1 && c !== '\uFFFD') set.add(c);
    }
  return set;
})();

/**
 * 旧字体 → 新字体（OpenCC JPShinjitaiCharacters, Apache-2.0。data/jp-shinjitai.tsv）。例 廳→庁 國→国 驛→駅。
 * 表は「新字体<TAB>旧字体 …」なので逆向きに引く。表に無い字はそのまま。
 */
const TO_SHINJITAI = (() => {
  const m = new Map<string, string>();
  for (const l of readFileSync(new URL('../data/jp-shinjitai.tsv', import.meta.url), 'utf8').split(/\r?\n/)) {
    if (!l || l.startsWith('#')) continue;
    const [shin, olds] = l.split('\t');
    for (const o of (olds ?? '').split(' ')) if (o && o !== shin) m.set(o, shin);
  }
  return m;
})();

/**
 * 駅名の「한자」から括弧書きを外し、互換漢字を NFC で通常の字に、旧字体を新字体に直してから、
 * 日本で読める漢字だけなら返す。
 */
function usableKanji(raw: string): string | undefined {
  const k = [...raw.replace(/[(（].*$/, '').trim().normalize('NFC')].map((c) => TO_SHINJITAI.get(c) ?? c).join('');
  if (!k) return undefined;
  return [...k].every((c) => /[0-9]/.test(c) || JIS_LEVEL1.has(c)) ? k : undefined;
}

/**
 * 交通公社の駅のトイレのデータに残っている旧駅名 → 現在の駅名（「역명다국어표기」に載っている名前）。
 * 당고개 → 불암산（2024-10 改称）、뚝섬유원지 → 자양(뚝섬한강공원)（2024-02 改称）。路線も一致したときだけ置き換える。
 */
const RENAMED: Record<string, string> = { '4호선|당고개': '불암산', '7호선|뚝섬유원지': '자양' };

type StationName = { ja: string; kj?: string };

function readStationNames(): (name: string, line: string) => StationName | undefined {
  const text = readFileSync(new URL('../data/metro-station-names.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.length);
  const head = lines[0].split(',').map((h) => h.trim());
  const iLine = head.indexOf('호선');
  const iKo = head.indexOf('한글');
  const iJa = head.indexOf('일본어');
  const iKj = head.indexOf('한자');
  if (iLine < 0 || iKo < 0 || iJa < 0 || iKj < 0) throw new Error('metro-station-names.csv の列が想定と違います');
  const byLine = new Map<string, StationName>();
  const byName = new Map<string, StationName[]>();
  for (const l of lines.slice(1)) {
    const c = l.split(',').map((x) => x.trim());
    const ko = normStation(c[iKo] ?? '');
    const ja = c[iJa] ?? '';
    if (!ko || !ja) continue;
    const kj = usableKanji(c[iKj] ?? '');
    const v: StationName = { ja, ...(kj && { kj }) };
    byLine.set(`${c[iLine]}|${ko}`, v);
    if (!byName.has(ko)) byName.set(ko, []);
    byName.get(ko)!.push(v);
  }
  return (name, line) => {
    const old = normStation(name);
    const ko = RENAMED[`${line}|${old}`] ?? old;
    const hit = byLine.get(`${line}|${ko}`);
    if (hit) return hit;
    // 路線が違う表記でも、同じ駅名の表記が 1 通りしかなければ使う
    const s = byName.get(ko) ?? [];
    const uniq = new Set(s.map((v) => JSON.stringify(v)));
    return uniq.size === 1 ? s[0] : undefined;
  };
}
const normStation = (s: string) => s.replace(/\(.*?\)/g, '').trim().replace(/역$/, '');

const raw = await fetchAll('mgisToiletPoi', process.env.RAW_IN);

/**
 * 駅の座標は「서울시 역사마스터 정보」（OA-21232, subwayStationMaster）から取る。
 * 交通公社の駅のトイレの CSV の緯度・経度は、隣の駅の座標になっている行が多い（2026-12 に確認: 照合できた 209 駅中 81 駅が 400m 以上ずれ）。
 * 路線と駅名（括弧書きと 역 を外す・改称は新しい名前）で引き、見つからない駅のトイレは出さない（推測で座標を付けない）。
 */
const SNAPSHOT = new URL('../data/station-master.json', import.meta.url);
const okMaster = (rows: any[]) =>
  Array.isArray(rows) && rows.length >= 500 && rows.every((m) => m.BLDN_NM && m.ROUTE && Number.isFinite(Number(m.LAT)) && Number.isFinite(Number(m.LOT)));
/** 駅マスタ: API が成功したらそれを使う（--update-station-snapshot を付けた時だけ data/station-master.json を上書き）。失敗・終了時は保存してあるスナップショット */
async function loadMaster(): Promise<{ rows: any[]; source: string }> {
  try {
    const rows = await fetchAll('subwayStationMaster', process.env.STATION_MASTER_IN);
    if (!okMaster(rows)) throw new Error(`件数・形がおかしい: ${rows?.length}`);
    if (process.argv.includes('--update-station-snapshot')) {
      const slim = rows
        .map((m) => ({ BLDN_ID: m.BLDN_ID, BLDN_NM: m.BLDN_NM, ROUTE: m.ROUTE, LAT: m.LAT, LOT: m.LOT }))
        .sort((a, b) => String(a.BLDN_ID).localeCompare(String(b.BLDN_ID)) || a.ROUTE.localeCompare(b.ROUTE));
      writeFileSync(SNAPSHOT, JSON.stringify(slim, null, 0).replace(/\},\{/g, '},\n{') + '\n');
    }
    return { rows, source: 'api' };
  } catch (e) {
    const rows = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
    if (!okMaster(rows)) throw new Error('駅マスタのスナップショットも使えません');
    console.log(`::warning::駅マスタを API から取れなかったので、保存してあるスナップショットを使います: ${hide(String(e)).slice(0, 200)}`);
    return { rows, source: 'snapshot' };
  }
}
const { rows: master, source: masterSource } = await loadMaster();
function stationCoord(name: string, line: string): { la: number; lo: number } | undefined {
  const old = normStation(name);
  const ko = RENAMED[`${line}|${old}`] ?? old;
  const pick = (m: any) => ({ la: Number(m.LAT), lo: Number(m.LOT) });
  // 改称した駅は、駅マスタが旧名のままのこともある（2026-12: 7호선 뚝섬유원지）。同じ路線の同じ駅なので旧名でも引く
  let same = master.filter((m) => normStation(String(m.BLDN_NM)) === ko);
  if (!same.length && ko !== old) same = master.filter((m) => normStation(String(m.BLDN_NM)) === old);
  const onLine = same.find((m) => m.ROUTE === line);
  if (onLine) return pick(onLine);
  // 路線名が違う（例 4호선 と 진접선）時は、同じ駅名が 1 か所（座標が 300m 以内にまとまる）だけなら使う
  if (!same.length) return undefined;
  const c = pick(same[0]);
  return same.every((m) => distanceM(c, pick(m)) <= 300) ? c : undefined;
}
const stat: Record<string, number | string> = { apiRows: raw.length };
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
const stNoCoordNames = new Set<string>();
let stKj = 0;
const stNoJa = new Set<string>();
const st: Toilet[] = [];
let stNoCoord = 0;
for (const r of metro.rows) {
  const pos = stationCoord(r['역명'], r['운영노선명']);
  const la = pos?.la ?? NaN;
  const lo = pos?.lo ?? NaN;
  if (!Number.isFinite(la) || !Number.isFinite(lo) || !inSeoul(la, lo)) {
    stNoCoord++;
    stNoCoordNames.add(`${r['운영노선명']} ${r['역명']}`);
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
    // 改称された駅は韓国語も新しい駅名にする（現地の看板・NAVER Map と同じ名前）
    n: `${RENAMED[`${r['운영노선명']}|${normStation(r['역명'])}`] ?? r['역명']}역`,
    la: +la.toFixed(6),
    lo: +lo.toFixed(6),
    g: gu,
    h: parseHours(r['개방시간']),
    st: { line: r['운영노선명'], ...(gate && { gate }), ...(floor && { floor }), ...(exit && { exit }) },
  };
  if (accN > 0) t.acc = true;
  const nm = jaName(r['역명'], r['운영노선명']);
  if (nm) {
    t.st!.ja = nm.ja;
    if (nm.kj) {
      t.st!.kj = nm.kj;
      stKj++;
    }
    stJa++;
  } else stNoJa.add(r['역명']);
  st.push(t);
}
Object.assign(stat, { metroRows: metro.rows.length, metroBlankLines: metro.blank, metroNoCoord: stNoCoord, metroKept: st.length, stationJa: stJa, stationKanji: stKj, masterSource, stationNoJa: stNoJa.size });
if (stNoCoordNames.size) console.log('駅マスタに座標が無い駅（出さない）:', [...stNoCoordNames].join(', '));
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
