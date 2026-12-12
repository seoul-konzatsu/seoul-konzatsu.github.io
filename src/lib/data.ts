import type { AreaNow, Level, Snapshot } from '../../shared/types.ts';

/** 自分たちのサイトの静的 JSON だけを読む（ソウル市 API は直接呼ばない） */
export const DATA_URL: string = import.meta.env.VITE_DATA_URL || `${import.meta.env.BASE_URL}data/latest.json`;

/**
 * 観測時刻からの経過で表示を変える。ソウル市データ自体が約30分遅れ、収集は15分ごと、
 * GitHub の予約実行もさらに遅れることがあるので余裕を持たせる。
 * - DELAY_MS を超える or 今回取得に失敗（stale）→ 値は出しつつ「更新が遅れています」
 * - HIDE_MS を超える → 値を出さず「データ更新待ち」
 */
export const DELAY_MS = 90 * 60_000;
export const HIDE_MS = 180 * 60_000;
/** サイト全体のデータがこれより古ければ上部に注意を出す */
export const SITE_DELAY_MS = 45 * 60_000;
/** 予報を見せる範囲（いまから） */
export const FORECAST_SPAN_MS = 12 * 3600_000;

export interface Point {
  state: 'ok' | 'stale';
  lvl: Level | null;
  min: number;
  max: number;
  /** 観測時刻 */
  t: string | null;
  /** 更新が遅れている（前回値を表示中） */
  delayed: boolean;
}

export class DataError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export async function loadSnapshot(): Promise<Snapshot> {
  let res: Response;
  try {
    // ?t= でブラウザ・Service Worker のキャッシュを避ける（CDN はクエリを無視する）
    const sep = DATA_URL.includes('?') ? '&' : '?';
    res = await fetch(`${DATA_URL}${sep}t=${Date.now()}`, { cache: 'no-store' });
  } catch {
    throw new DataError('NETWORK');
  }
  if (!res.ok) {
    let code = `HTTP_${res.status}`;
    try {
      code = (await res.json()).error ?? code;
    } catch {
      /* ignore */
    }
    throw new DataError(code);
  }
  const s = (await res.json()) as Snapshot;
  if (s?.v !== 2 || !Array.isArray(s.areas)) throw new DataError('SHAPE');
  return s;
}

const age = (a: AreaNow, now: number) => now - Date.parse(a.t);

/** いまの実測値 */
export function pointNow(a: AreaNow | undefined, now = Date.now()): Point {
  if (!a || age(a, now) > HIDE_MS) return { state: 'stale', lvl: null, min: 0, max: 0, t: a?.t ?? null, delayed: false };
  return { state: 'ok', lvl: a.lvl, min: a.min, max: a.max, t: a.t, delayed: !!a.stale || age(a, now) > DELAY_MS };
}

export interface Bar {
  t: string;
  lvl: Level;
  min: number;
  max: number;
}

/**
 * いまから 12 時間の予報（ソウル市の予報値そのまま）。
 * 予報は毎時ちょうど（例 23:00）の値なので、いまの時刻の 30 分前より後〜12 時間後までを使う。
 * データが古ければ本数が減る（作り足さない）。
 */
export function forecastWindow(a: AreaNow | undefined, now = Date.now()): Bar[] {
  if (!a || age(a, now) > HIDE_MS) return [];
  const from = now - 30 * 60_000;
  const to = now + FORECAST_SPAN_MS;
  return a.fc.filter((f) => {
    const ms = Date.parse(f.t);
    return ms > from && ms <= to;
  });
}

export interface CalmRange {
  first: string;
  last: string;
  /** いまの実測から続いている */
  fromNow: boolean;
}

/**
 * 「ゆったり」が続く時間帯。いまの実測が「ゆったり」ならそこから始める。
 * 予報は毎時の値なので、続いている時刻をまとめるだけ（間を推測で埋めない）。
 */
export function calmRanges(a: AreaNow | undefined, bars: Bar[], now = Date.now()): CalmRange[] {
  const p = pointNow(a, now);
  const out: CalmRange[] = [];
  let cur: CalmRange | null = null;
  if (p.state === 'ok' && !p.delayed && p.lvl === 0 && a) {
    cur = { first: a.t, last: a.t, fromNow: true };
    out.push(cur);
  }
  let prevMs = cur ? Date.parse(cur.first) : 0;
  for (const b of bars) {
    const ms = Date.parse(b.t);
    if (b.lvl === 0 && cur && ms - prevMs <= 3600_000) cur.last = b.t;
    else if (b.lvl === 0) {
      cur = { first: b.t, last: b.t, fromNow: false };
      out.push(cur);
    } else cur = null;
    prevMs = ms;
  }
  return out;
}

export interface HourCell {
  /** その時間の始まり（例 15:00） */
  t: number;
  /** now: いまの実測 / fc: 予報 / none: データなし（推測で埋めない） */
  kind: 'now' | 'fc' | 'none';
  lvl: Level | null;
  min: number;
  max: number;
}

export const HOURS = 12;

/**
 * ホーム・詳細・共有カードで共通の 12 時間（いまの時刻が属する時間から 1 時間ごと）。
 * 最初のマスはいまの実測（遅れていなければ）、その後はその時刻ちょうどの予報。無い時間は空白。
 */
export function hourCells(a: AreaNow | undefined, now = Date.now()): HourCell[] {
  const h0 = Math.floor(now / 3600_000) * 3600_000;
  const p = pointNow(a, now);
  const fc = a && age(a, now) <= HIDE_MS ? a.fc : [];
  return Array.from({ length: HOURS }, (_, i) => {
    const t = h0 + i * 3600_000;
    if (i === 0) return p.state === 'ok' && !p.delayed && p.lvl !== null ? { t, kind: 'now', lvl: p.lvl, min: p.min, max: p.max } : { t, kind: 'none', lvl: null, min: 0, max: 0 };
    const f = fc.find((x) => Date.parse(x.t) === t);
    return f ? { t, kind: 'fc', lvl: f.lvl, min: f.min, max: f.max } : { t, kind: 'none', lvl: null, min: 0, max: 0 };
  });
}

/** 12 時間の最初と最後の時刻（見出しの「15時〜翌2時」用） */
export const hourSpan = (now = Date.now()) => {
  const h0 = Math.floor(now / 3600_000) * 3600_000;
  return [h0, h0 + (HOURS - 1) * 3600_000] as const;
};
