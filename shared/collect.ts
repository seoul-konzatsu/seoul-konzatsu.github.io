// ソウル市リアルタイム都市データ（citydata_ppltn）を取得して正規化する。
// GitHub Actions の収集ジョブとローカル開発サーバーから使う（ブラウザからは呼ばない）。
// 注意: 認証キーを含む URL やレスポンス本文はログ・エラーに出さないこと。

import type { AreaNow, Forecast, Level, Snapshot } from './types.ts';

/** 取得直後の値（at / stale は merge で付ける） */
export type Fresh = Omit<AreaNow, 'at' | 'stale'>;

// 2026-12-10 に https を試験: :8088 は TLS 非対応 (ERR_SSL_WRONG_VERSION_NUMBER)、:443 は応答なし。http のまま。
const BASE = 'http://openapi.seoul.go.kr:8088';

const LEVEL_KO: Record<string, Level> = {
  '여유': 0,
  '보통': 1,
  '약간 붐빔': 2,
  '붐빔': 3,
};

export class CollectError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function toLevel(s: unknown): Level | null {
  if (typeof s !== 'string') return null;
  const v = LEVEL_KO[s.trim()];
  return v === undefined ? null : v;
}

function toNum(s: unknown): number {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** "2026-12-10 21:35" (KST) → "2026-12-10T21:35:00+09:00" */
function toIso(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/);
  return m ? `${m[1]}T${m[2]}:${m[3]}:00+09:00` : null;
}

export function normalize(raw: any, code: string): Fresh | null {
  const lvl = toLevel(raw?.AREA_CONGEST_LVL);
  const t = toIso(raw?.PPLTN_TIME);
  if (lvl === null || !t) return null;
  const fc: Forecast[] = [];
  if (raw?.FCST_YN === 'Y' && Array.isArray(raw?.FCST_PPLTN)) {
    for (const f of raw.FCST_PPLTN) {
      const fl = toLevel(f?.FCST_CONGEST_LVL);
      const ft = toIso(f?.FCST_TIME);
      if (fl === null || !ft) continue;
      fc.push({ t: ft, lvl: fl, min: toNum(f.FCST_PPLTN_MIN), max: toNum(f.FCST_PPLTN_MAX) });
    }
    fc.sort((a, b) => a.t.localeCompare(b.t));
  }
  return {
    code: typeof raw?.AREA_CD === 'string' ? raw.AREA_CD : code,
    lvl,
    min: toNum(raw.AREA_PPLTN_MIN),
    max: toNum(raw.AREA_PPLTN_MAX),
    t,
    fc,
  };
}

export async function fetchArea(key: string, code: string, timeoutMs = 10_000): Promise<Fresh> {
  const url = `${BASE}/${encodeURIComponent(key)}/json/citydata_ppltn/1/5/${encodeURIComponent(code)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
  } catch {
    throw new CollectError('NETWORK', `${code}: network error`);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new CollectError('HTTP', `${code}: HTTP ${res.status}`);
  const text = await res.text();
  // キー不正などは JSON ではなく XML（<RESULT><CODE>INFO-100</CODE>…）で返ることがある
  if (text.trimStart().startsWith('<')) {
    const c = text.match(/<CODE>([^<]+)<\/CODE>/)?.[1] ?? 'XML';
    throw new CollectError(c, `${code}: API ${c}`);
  }
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    throw new CollectError('PARSE', `${code}: invalid JSON`);
  }
  // キー不正などのエラーは { RESULT: { CODE, MESSAGE } } の形で返る
  const result = body?.RESULT ?? body?.['SeoulRtd.citydata_ppltn']?.RESULT;
  const rows = body?.['SeoulRtd.citydata_ppltn'];
  if (!Array.isArray(rows) || rows.length === 0) {
    const c = result?.['RESULT.CODE'] ?? result?.CODE ?? 'EMPTY';
    throw new CollectError(String(c), `${code}: API ${c}`);
  }
  const area = normalize(rows[0], code);
  if (!area) throw new CollectError('SHAPE', `${code}: unexpected shape`);
  return area;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface PoliteOptions {
  /** 同時リクエスト数の上限 */
  concurrency?: number;
  /** リクエスト開始の最小間隔（全体で共通、ミリ秒） */
  gapMs?: number;
  /** 1リクエストのタイムアウト（ミリ秒） */
  timeoutMs?: number;
  /** 失敗時の再試行回数（指数バックオフ 1s → 2s …） */
  retries?: number;
  /** 全体の持ち時間。過ぎたら再試行も新規リクエストもしない（ミリ秒） */
  deadlineMs?: number;
}

/**
 * サーバーに負担をかけない取得: 同時 3 件まで・開始間隔 300ms・タイムアウト 10 秒・
 * 再試行 2 回（指数バックオフ）。キー不正（INFO-100）は全件同じなので即中止。
 */
export async function collect(
  key: string,
  codes: string[],
  opts: PoliteOptions = {},
): Promise<{ areas: Fresh[]; failed: string[]; errors: string[]; requests: number }> {
  if (!key) throw new CollectError('NO_KEY', 'SEOUL_API_KEY is not set');
  const { concurrency = 3, gapMs = 300, timeoutMs = 10_000, retries = 2, deadlineMs = 140_000 } = opts;
  const t0 = Date.now();
  const areas: Fresh[] = [];
  const failed: string[] = [];
  const errors: string[] = [];
  let next = 0;
  let nextStart = Date.now();
  let requests = 0;
  let fatal: unknown = null;

  /** 全ワーカー共通で、リクエスト開始を gapMs 以上あける */
  async function slot() {
    const at = Math.max(Date.now(), nextStart);
    nextStart = at + gapMs;
    const wait = at - Date.now();
    if (wait > 0) await sleep(wait);
  }

  async function worker() {
    while (next < codes.length && !fatal) {
      const code = codes[next++];
      // 全体の持ち時間を過ぎたら新しいリクエストは出さない（実行時間の上限を守る）
      if (Date.now() - t0 > deadlineMs) {
        failed.push(code);
        errors.push(`${code}: time budget exceeded`);
        continue;
      }
      let lastErr: unknown = null;
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (attempt > 0) {
          if (Date.now() - t0 > deadlineMs) break;
          await sleep(1000 * 2 ** (attempt - 1) + Math.random() * 250);
        }
        await slot();
        requests++;
        try {
          areas.push(await fetchArea(key, code, timeoutMs));
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (e instanceof CollectError && e.code.startsWith('INFO-100')) {
            fatal = e;
            return;
          }
        }
      }
      if (lastErr) {
        failed.push(code);
        errors.push(lastErr instanceof Error ? lastErr.message : String(lastErr));
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, codes.length) }, worker));
  if (fatal) throw fatal;
  areas.sort((a, b) => a.code.localeCompare(b.code));
  return { areas, failed: failed.sort(), errors, requests };
}

/**
 * 今回の取得結果と前回のスナップショットを合わせる。
 * 失敗したエリアは前回値を残して stale を付ける（24 時間より古い前回値は捨てる）。
 */
export function merge(fresh: Fresh[], failed: string[], prev: Snapshot | null, codes: string[], now = new Date()): Snapshot {
  const at = now.toISOString();
  const byFresh = new Map(fresh.map((a) => [a.code, a]));
  const byPrev = new Map((prev?.areas ?? []).map((a) => [a.code, a]));
  const cutoff = now.getTime() - 24 * 3600_000;
  const areas: AreaNow[] = [];
  for (const code of codes) {
    const f = byFresh.get(code);
    if (f) {
      areas.push({ ...f, at });
      continue;
    }
    const p = byPrev.get(code);
    if (p && Date.parse(p.at) > cutoff) areas.push({ ...p, stale: true });
  }
  return { v: 2, updatedAt: at, areas, failed: [...failed].sort() };
}
