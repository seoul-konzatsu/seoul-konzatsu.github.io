import type { AreaNow, Level, Snapshot } from '../../shared/types.ts';
import { fmtHM, fmtWhen } from './format.ts';
import { LEVELS } from './levels.ts';
import { t } from '../i18n/index.ts';

/** 自分たちのサイトの静的 JSON だけを読む（ソウル市 API は直接呼ばない） */
export const DATA_URL: string = import.meta.env.VITE_DATA_URL || `${import.meta.env.BASE_URL}data/latest.json`;

/** 表示する時間（いまから何時間後か） */
export type Offset = 0 | 1 | 2 | 3 | 6 | 12;
export const HOME_OFFSETS: Offset[] = [0, 1, 3, 6];
export const MAP_OFFSETS: Offset[] = [0, 1, 2, 3, 6, 12];
/** その時間の目安の時刻（正時に丸める） */
export const offsetTime = (o: Offset, now = Date.now()) => Math.round((now + o * 3600_000) / 3600_000) * 3600_000;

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

export type PointState = 'ok' | 'stale' | 'noforecast';

export interface Point {
  state: PointState;
  lvl: Level | null;
  min: number;
  max: number;
  /** 値の時刻（実測 or 予測） */
  t: string | null;
  forecast: boolean;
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
    // ?t= で CDN・ブラウザのキャッシュを避ける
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

/** いま / +Nh の値 */
export function pointAt(a: AreaNow | undefined, offset: Offset, now = Date.now()): Point {
  if (!a || age(a, now) > HIDE_MS) return { state: 'stale', lvl: null, min: 0, max: 0, t: a?.t ?? null, forecast: false, delayed: false };
  const delayed = !!a.stale || age(a, now) > DELAY_MS;
  if (offset === 0) return { state: 'ok', lvl: a.lvl, min: a.min, max: a.max, t: a.t, forecast: false, delayed };
  const target = now + offset * 3600_000;
  let best: AreaNow['fc'][number] | null = null;
  let bestD = Infinity;
  for (const f of a.fc) {
    const d = Math.abs(Date.parse(f.t) - target);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  if (!best || bestD > 90 * 60_000) return { state: 'noforecast', lvl: null, min: 0, max: 0, t: null, forecast: true, delayed };
  return { state: 'ok', lvl: best.lvl, min: best.min, max: best.max, t: best.t, forecast: true, delayed };
}

export interface Bar {
  t: string;
  lvl: Level;
  min: number;
  max: number;
  now: boolean;
}

/** グラフと見込み文の共通データ: 実測（いま）+ 予報（最大12本） */
export function timeline(a: AreaNow): Bar[] {
  return [
    { t: a.t, lvl: a.lvl, min: a.min, max: a.max, now: true },
    ...a.fc.filter((f) => f.t > a.t).slice(0, 12).map((f) => ({ ...f, now: false })),
  ];
}

/**
 * 見込み文。必ず timeline() と同じデータ・同じ段階名から作る（グラフの色と一致）。
 * - いま空いている/ふつう → 最初に「やや混雑」以上になる時刻。なければ最初の変化。
 * - いま混雑系 → 最初に下がる時刻。
 * - 変化なし → 「明日9時まで空いている」
 * 日付をまたぐ時刻には必ず「明日」を付ける。
 */
export function outlook(a: AreaNow | undefined, from: Point, now = Date.now()): string {
  if (!a || from.state === 'stale') return t('state.stale');
  if (from.delayed) return t('state.delayed', { hm: fmtHM(a.t) });
  if (from.state === 'noforecast' || from.lvl === null) return t('state.noforecast');
  const bars = timeline(a).filter((b) => from.t !== null && b.t > from.t);
  if (!bars.length) return t('outlook.end');
  const base = from.lvl;
  const change = (b: Bar) => t('outlook.change', { when: fmtWhen(b.t, now), label: LEVELS[b.lvl].label });
  if (base <= 1) {
    const hit = bars.find((b) => b.lvl >= 2) ?? bars.find((b) => b.lvl !== base);
    if (hit) return change(hit);
  } else {
    const hit = bars.find((b) => b.lvl < base);
    if (hit) return change(hit);
  }
  return t('outlook.steady', { until: fmtWhen(bars[bars.length - 1].t, now), label: LEVELS[base].label });
}

/** 「やや混雑」以上になる最初の時刻（ミリ秒）。予報内になければ Infinity。夜間の並び順に使う */
export function firstBusyAt(a: AreaNow | undefined): number {
  if (!a) return Infinity;
  const b = timeline(a).find((x) => !x.now && x.lvl >= 2);
  return b ? Date.parse(b.t) : Infinity;
}

/** ホーム上部の要約 1 行 */
export function summaryLine(points: Point[], offset: Offset, observedAt: string, now = Date.now()): string {
  const ok = points.filter((p) => p.state === 'ok' && p.lvl !== null);
  if (!ok.length) return t('summary.stale');
  // いま = データの観測時刻、予報 = その時刻
  const at = offset === 0 ? t('time.atPoint', { hm: fmtHM(observedAt) }) : t('time.around', { when: fmtWhen(offsetTime(offset, now), now) });
  const busy = ok.filter((p) => (p.lvl as number) >= 2).length;
  const calm = ok.filter((p) => p.lvl === 0).length;
  const k = offset === 0 ? 'now' : 'fc';
  if (busy) return t(`summary.busy.${k}`, { at, n: busy });
  if (calm / ok.length >= 0.8) return t(`summary.calm.${k}`, { at });
  return t(`summary.quiet.${k}`, { at });
}
