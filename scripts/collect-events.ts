// 「このエリアの予定」のデータを作る → data/events.json（形は shared/events.ts）
// 使い方: node scripts/collect-events.ts <出力先.json>
//   SEOUL_API_KEY  ソウル市 Open API の認証キー（必須）
//   DEEPL_API_KEY  DeepL API の認証キー（任意。無ければ行事名は韓国語のまま）
//   PREV_URL       公開中の events.json（任意）。翻訳の使い回しと、取得に失敗した時の引き継ぎに使う
//   FORCE_CULTURE=1  前回から 20 時間たっていなくてもイベントを取り直す
//   ACC_IN / CULTURE_IN  ローカルの検証用（API の代わりに読むファイル）
// 呼び出し回数: 交通規制 1 回（実行ごと）、イベント約 20 回（1 日 1 回。1,000 件ずつ、全約 2 万件）、DeepL は新しい行事名がある時だけ。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  areasAt,
  kstDate,
  tm5181ToLngLat,
  type AreaShapes,
  type Control,
  type CultureEvent,
  type EventsData,
} from '../shared/events.ts';

const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/collect-events.ts <out.json>');
const key = process.env.SEOUL_API_KEY ?? '';
const deeplKey = process.env.DEEPL_API_KEY ?? '';
const hide = (s: string) => [key, deeplKey].filter(Boolean).reduce((t, k) => t.split(k).join('***'), s);
const now = Date.now();
const today = kstDate(now);
const shapes = JSON.parse(readFileSync(new URL('../public/data/areas.geojson', import.meta.url), 'utf8')) as AreaShapes;
const stat: Record<string, number | string> = {};

async function get(url: string, tries = 3): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= tries) throw new Error(hide(String(e)));
      await new Promise((ok) => setTimeout(ok, 2000 * i));
    }
  }
}
const api = (fmt: 'json' | 'xml', svc: string, s: number, e: number) =>
  `http://openapi.seoul.go.kr:8088/${encodeURIComponent(key)}/${fmt}/${svc}/${s}/${e}/`;

// ---- 前回のデータ ----
let prev: EventsData | null = null;
if (process.env.PREV_URL) {
  try {
    const p = JSON.parse(await get(`${process.env.PREV_URL}?t=${now}`, 2)) as EventsData;
    if (p?.v === 1) prev = p;
  } catch (e) {
    console.log(`前回のデータは読めませんでした（初回なら問題なし）: ${hide(String(e)).slice(0, 120)}`);
  }
}

// ---- 交通規制・集会（실시간 돌발 정보。XML だけ） ----
const unXml = (s: string) =>
  s
    .replace(/&#13;|&#xD;|\r/gi, '\n')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
const kstIso = (ymd: string, hms: string) => {
  const t = hms.padEnd(6, '0');
  if (!/^\d{8}$/.test(ymd) || !/^\d{6}$/.test(t)) return null;
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:00+09:00`;
};

async function collectControls(): Promise<Control[]> {
  const xml = process.env.ACC_IN ? readFileSync(process.env.ACC_IN, 'utf8') : await get(api('xml', 'AccInfo', 1, 1000));
  const code = xml.match(/<CODE>([^<]+)<\/CODE>/)?.[1];
  if (code !== 'INFO-000' && code !== 'INFO-200') throw new Error(`AccInfo: ${code ?? '応答がおかしい'}`);
  const rows = [...xml.matchAll(/<row>([\s\S]*?)<\/row>/g)].map((m) =>
    Object.fromEntries([...m[1].matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)].map((a) => [a[1], unXml(a[2])])),
  );
  stat.accRows = rows.length;
  const dayEnd = Date.parse(`${today}T24:00:00+09:00`);
  const list: Control[] = [];
  for (const r of rows) {
    // 돌발유형 A10 = 집회및행사（コード表 AccMainCode）。それ以外（工事・事故など）は出さない
    if (r.acc_type !== 'A10') continue;
    const s = kstIso(r.occr_date ?? '', r.occr_time ?? '');
    const e = kstIso(r.exp_clr_date ?? '', r.exp_clr_time ?? '');
    const ko = (r.acc_info ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
    if (!s || !e || !ko) continue;
    // 今日（韓国時間）に掛かっていて、まだ終わっていないものだけ
    if (Date.parse(e) <= now || Date.parse(s) >= dayEnd) continue;
    const [lng, lat] = tm5181ToLngLat(Number(r.grs80tm_x), Number(r.grs80tm_y));
    const a = areasAt(shapes, lng, lat);
    if (!a.length) continue;
    list.push({ s, e, ko, a });
  }
  stat.controls = list.length;
  return list.sort((x, y) => x.s.localeCompare(y.s));
}

// ---- イベント（문화행사 정보） ----
async function collectCulture(): Promise<CultureEvent[]> {
  let rows: any[];
  if (process.env.CULTURE_IN) rows = JSON.parse(readFileSync(process.env.CULTURE_IN, 'utf8'));
  else {
    rows = [];
    let total = Infinity;
    for (let s = 1; s <= total; s += 1000) {
      const body = JSON.parse(await get(api('json', 'culturalEventInfo', s, s + 999)));
      const b = body?.culturalEventInfo;
      if (!b?.row) throw new Error(hide(`culturalEventInfo: ${JSON.stringify(body?.RESULT ?? body).slice(0, 200)}`));
      total = Number(b.list_total_count);
      rows.push(...b.row);
      stat.cultureCalls = (Number(stat.cultureCalls) || 0) + 1;
    }
  }
  stat.cultureRows = rows.length;
  if (rows.length < 5000) throw new Error(`culturalEventInfo の件数が少なすぎます: ${rows.length}`);
  const list: CultureEvent[] = [];
  for (const r of rows) {
    const s = String(r.STRTDATE ?? '').slice(0, 10);
    const e = String(r.END_DATE ?? '').slice(0, 10);
    // 今日以降に終わるものだけ
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e) || e < today) continue;
    const url = String(r.HMPG_ADDR ?? '');
    const t = String(r.TITLE ?? '').trim();
    if (!t || !/^https:\/\/culture\.seoul\.go\.kr\//.test(url)) continue;
    const a = areasAt(shapes, Number(r.LOT), Number(r.LAT));
    if (!a.length) continue;
    list.push({
      t,
      s,
      e,
      ...(r.IS_FREE === '무료' ? { free: true } : r.IS_FREE === '유료' ? { free: false } : {}),
      cat: String(r.CODENAME ?? ''),
      url,
      a,
    });
  }
  stat.events = list.length;
  return list.sort((x, y) => x.s.localeCompare(y.s) || x.t.localeCompare(y.t));
}

// ---- 翻訳（DeepL）: 行事名と交通規制の文。同じ文は前回の訳を使い、訳し直さない ----
// 契約は DeepL API Developer（総量 100 万字、毎月の初期化なし）。使い切らないよう、累計 80 万字で翻訳を止める。
// 一回の実行で送る量にも上限を付ける。キーの誤り・上限超えでも収集は止めず、韓国語の原文だけを出す。
/** 累計の使用量がこれを超えたら翻訳しない */
const DEEPL_STOP_AT = 800_000;
/** 1 回の実行で DeepL に送る文字数の上限 */
const MAX_CHARS_PER_RUN = 30_000;
type Translatable = { src: string; ja?: string };
const deeplHost = deeplKey.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
const deeplHeaders = { Authorization: `DeepL-Auth-Key ${deeplKey}` };

/** DeepL の累計使用量（/v2/usage）。取れなければ null */
async function deeplUsage(): Promise<{ count: number; limit: number } | null> {
  try {
    const r = await fetch(`${deeplHost}/v2/usage`, { headers: deeplHeaders, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = (await r.json()) as { character_count?: number; character_limit?: number };
    if (!Number.isFinite(j.character_count) || !Number.isFinite(j.character_limit)) throw new Error('応答の形がおかしい');
    return { count: j.character_count!, limit: j.character_limit! };
  } catch (e) {
    console.log(`::warning::DeepL の使用量を取得できませんでした: ${hide(String(e)).slice(0, 160)}`);
    return null;
  }
}

async function translate(items: Translatable[]): Promise<boolean> {
  const cache = new Map<string, string>();
  for (const ev of prev?.events ?? []) if (ev.ja) cache.set(ev.t, ev.ja);
  for (const c of prev?.controls ?? []) if (c.ja) cache.set(c.ko, c.ja);
  const todo = [...new Set(items.filter((x) => !cache.has(x.src)).map((x) => x.src))];
  stat.textsCached = items.filter((x) => cache.has(x.src)).length;
  stat.textsToTranslate = todo.length;
  stat.deeplHost = deeplKey ? (deeplKey.endsWith(':fx') ? 'api-free' : 'api') : 'none';
  if (deeplKey && todo.length) {
    // 使用量が分からない時は、上限を超えないことを確かめられないので訳さない
    const before = await deeplUsage();
    if (before) {
      stat.deeplUsedBefore = before.count;
      stat.deeplLimit = before.limit;
    }
    const budget = before ? Math.min(MAX_CHARS_PER_RUN, DEEPL_STOP_AT - before.count, before.limit - before.count) : 0;
    if (before && budget <= 0)
      console.log(`::warning::DeepL の累計使用量が ${before.count} 字（止める目安 ${DEEPL_STOP_AT} 字）なので翻訳を止めています`);
    let sent = 0;
    const queue = todo.filter((t) => t.length <= budget);
    for (let i = 0; i < queue.length; ) {
      const batch: string[] = [];
      while (i < queue.length && batch.length < 50 && sent + queue[i].length <= budget) {
        batch.push(queue[i]);
        sent += queue[i].length;
        i++;
      }
      if (!batch.length) break;
      try {
        const r = await fetch(`${deeplHost}/v2/translate`, {
          method: 'POST',
          headers: { ...deeplHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: batch, source_lang: 'KO', target_lang: 'JA', preserve_formatting: true }),
          signal: AbortSignal.timeout(60_000),
        });
        // 403 = キーの誤り、456 = 上限超え
        if (!r.ok) throw new Error(`HTTP ${r.status}${r.status === 456 ? '（上限超え）' : r.status === 403 ? '（キーが使えない）' : ''}`);
        const j = (await r.json()) as { translations: { text: string }[] };
        batch.forEach((t, k) => {
          const ja = j.translations[k]?.text?.trim();
          if (ja) cache.set(t, ja);
        });
      } catch (e) {
        sent -= batch.reduce((n, t) => n + t.length, 0);
        // 翻訳できなくても韓国語だけで出す
        console.log(`::warning::DeepL で翻訳できませんでした: ${hide(String(e)).slice(0, 160)}`);
        break;
      }
    }
    stat.charsSentToDeepL = sent;
    if (before && sent) {
      const after = await deeplUsage();
      if (after) stat.deeplUsedAfter = after.count;
    }
  }
  for (const x of items) if (cache.has(x.src)) x.ja = cache.get(x.src);
  return items.some((x) => x.ja);
}

// ---- まとめる（片方が失敗しても、もう片方と前回のデータで出す） ----
const iso = new Date(now).toISOString();
const data: EventsData = { v: 1, controlsAt: null, controls: [], cultureAt: null, events: [] };

try {
  data.controls = await collectControls();
  data.controlsAt = iso;
} catch (e) {
  console.log(`::warning::交通規制を取れませんでした。前回のデータ（取得時刻のまま）を引き継ぎます: ${hide(String(e)).slice(0, 200)}`);
  if (prev) {
    data.controls = prev.controls.filter((c) => Date.parse(c.e) > now);
    data.controlsAt = prev.controlsAt;
  }
}

const cultureFresh = prev?.cultureAt && now - Date.parse(prev.cultureAt) < 20 * 3600_000 && process.env.FORCE_CULTURE !== '1';
if (cultureFresh && prev) {
  data.events = prev.events.filter((ev) => ev.e >= today);
  data.cultureAt = prev.cultureAt;
  stat.culture = 'reused';
} else {
  try {
    data.events = await collectCulture();
    data.cultureAt = iso;
  } catch (e) {
    console.log(`::warning::イベントを取れませんでした。前回のデータを引き継ぎます: ${hide(String(e)).slice(0, 200)}`);
    if (prev) {
      data.events = prev.events.filter((ev) => ev.e >= today);
      data.cultureAt = prev.cultureAt;
    }
  }
}
{
  const items = [...data.events.map((ev) => ({ src: ev.t, ev })), ...data.controls.map((c) => ({ src: c.ko, c }))] as (Translatable & {
    ev?: CultureEvent;
    c?: Control;
  })[];
  if (await translate(items)) data.mt = 'DeepL';
  for (const x of items) {
    if (!x.ja) continue;
    if (x.ev) x.ev.ja = x.ja;
    if (x.c) x.c.ja = x.ja;
  }
}

const json = JSON.stringify(data);
if ((key && json.includes(key)) || (deeplKey && json.includes(deeplKey))) throw new Error('認証キーが出力に含まれています');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, json);
stat.bytes = Buffer.byteLength(json);
console.log(JSON.stringify(stat, null, 2));
