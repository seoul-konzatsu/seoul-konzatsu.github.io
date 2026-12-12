// GitHub Actions の収集ジョブ（認証キーを使う唯一の場所）。
// 使い方: SEOUL_API_KEY=... PREV_URL=https://.../data/latest.json node scripts/collect-snapshot.ts out/latest.json
//
// 1. 配信中の latest.json を取得（失敗したエリアの前回値として使う）
// 2. 121 か所を「同時 3 件・間隔 300ms・タイムアウト 10 秒・再試行 2 回」で取得
// 3. 収集全体が失敗（中止、または半数以上が失敗）したら、3 分待って 1 回だけやり直す。
//    やり直しは同じ回の中だけ。回の間隔は 15 分なので、ソウル市 API の一括取得は 15 分に最大 2 回。
//    認証キーの誤り（NO_KEY・INFO-100）はやり直しても直らないので、やり直さない。
// 4. やり直しても失敗なら書き出さずに終了コード 1（配信を止め、前のサイトを残す）
// 5. 形式検査に通ったものだけ書き出す
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AREA_CODES } from '../shared/areas.ts';
import { collect, merge, CollectError } from '../shared/collect.ts';
import { validateSnapshot } from '../shared/validate.ts';
import type { Snapshot } from '../shared/types.ts';

const out = process.argv[2];
if (!out) {
  console.error('usage: node scripts/collect-snapshot.ts <out.json>');
  process.exit(2);
}

async function loadPrev(url: string | undefined): Promise<Snapshot | null> {
  if (!url || !/^https:\/\//.test(url)) {
    console.log('前回データ: URL 未設定のため使わない');
    return null;
  }
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { signal: AbortSignal.timeout(10_000), headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const prev = await res.json();
    if (validateSnapshot(prev).length) throw new Error('形式が古い / 不正');
    console.log(`前回データ: ${prev.areas.length} 件 (${prev.updatedAt})`);
    return prev as Snapshot;
  } catch (e) {
    console.log(`前回データ: 取得できず (${e instanceof Error ? e.message : e})`);
    return null;
  }
}

/** やり直すまでの待ち時間 */
const RETRY_WAIT_MS = Number(process.env.RETRY_WAIT_MS ?? 3 * 60_000);
/** やり直しの回数（1 回だけ） */
const MAX_ATTEMPTS = 2;

type Attempt = { ok: true; result: Awaited<ReturnType<typeof collect>> } | { ok: false; reason: string; retryable: boolean };

async function attempt(): Promise<Attempt> {
  const t0 = Date.now();
  let result;
  try {
    result = await collect(process.env.SEOUL_API_KEY ?? '', AREA_CODES);
  } catch (e) {
    // キーやURLはログに出さない
    const code = e instanceof CollectError ? e.code : 'UNKNOWN';
    return { ok: false, reason: `収集を中止: ${code}`, retryable: !(code === 'NO_KEY' || code.startsWith('INFO-100')) };
  }
  const { areas, failed, errors, requests } = result;
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`取得: 成功 ${areas.length} / 失敗 ${failed.length} / リクエスト ${requests} 回 / ${sec} 秒`);
  if (errors.length) console.log('失敗の内訳: ' + errors.slice(0, 10).join(' | '));
  if (failed.length * 2 >= AREA_CODES.length)
    return { ok: false, reason: `${AREA_CODES.length} か所中 ${failed.length} か所で失敗（半数以上）`, retryable: true };
  return { ok: true, result };
}

const prev = await loadPrev(process.env.PREV_URL);
let got: Attempt = { ok: false, reason: '未実行', retryable: true };
for (let n = 1; n <= MAX_ATTEMPTS; n++) {
  if (n > 1) {
    console.log(`::warning::${got.ok ? '' : got.reason}。${RETRY_WAIT_MS / 1000} 秒待って 1 回だけやり直します。`);
    await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
  }
  got = await attempt();
  if (got.ok || !got.retryable) break;
}
if (!got.ok) {
  console.error(`::error::${got.reason}。配信を止めます。`);
  process.exit(1);
}
const { areas, failed } = got.result;

const snap = merge(areas, failed, prev, AREA_CODES);
const problems = validateSnapshot(snap);
if (problems.length) {
  console.error('::error::形式検査に失敗: ' + problems.slice(0, 10).join(' | '));
  process.exit(1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(snap));
const kept = snap.areas.filter((a) => a.stale).length;
console.log(`書き出し: ${out} (${snap.areas.length} 件、うち前回値 ${kept} 件)`);
