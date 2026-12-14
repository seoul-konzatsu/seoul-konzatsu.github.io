// 収集・配信の「回」を始めてよいかを決める（GitHub Actions 専用、外部パッケージなし）。
//
// - 直前の収集（どの実行のものでも）の開始から 15 分たつまで待つ → ソウル市 API は 15 分に 1 回まで
// - 待っている間に、このワークフローの新しい実行が来ていたら go=false で終了 → 新しい実行に引き継ぐ
// - この実行の開始から budget 分を過ぎたら、新しい回は始めない
//
// 環境変数: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_OUTPUT,
//           RUN_STARTED (この実行の開始 epoch 秒), INTERVAL_MIN (既定 15), BUDGET_MIN (既定 330)
import { appendFileSync } from 'node:fs';

const env = process.env;
const repo = env.GITHUB_REPOSITORY!;
const runId = Number(env.GITHUB_RUN_ID);
const intervalMs = Number(env.INTERVAL_MIN ?? 15) * 60_000;
const budgetMs = Number(env.BUDGET_MIN ?? 330) * 60_000;
const runStarted = Number(env.RUN_STARTED) * 1000;
const POLL_MS = 30_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GitHub API。502・503・504・429・接続タイムアウトなど一時的な失敗は、間をあけて 5 回まで試す
 * （実測: 2026-12-13〜14 に 502 と api.github.com への接続タイムアウトで「turn」が失敗していた）
 */
async function api(path: string): Promise<any> {
  const TRIES = 5;
  for (let i = 1; ; i++) {
    let retry = false;
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
        headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return res.json();
      retry = res.status >= 500 || res.status === 429;
      throw new Error(`GitHub API ${res.status} ${path}`);
    } catch (e) {
      // fetch 自体の失敗（接続できない・タイムアウト）も一時的なものとして扱う
      if (!(e instanceof Error && e.message.startsWith('GitHub API '))) retry = true;
      if (!retry || i >= TRIES) throw e;
      console.log(`GitHub API の一時的な失敗（${i}/${TRIES}）: ${e instanceof Error ? e.message : e}。${5 * i} 秒後にもう一度`);
      await sleep(5_000 * i);
    }
  }
}

function out(go: boolean, reason: string) {
  console.log(`go=${go}: ${reason}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `go=${go}\n`);
  process.exit(0);
}

const WAITING = new Set(['queued', 'pending', 'waiting', 'requested', 'in_progress']);

// 前回の収集開始は最初に 1 度だけ調べる（待っている間はほかの実行は収集しない: 同時に動くのは 1 実行だけ）
let lastCollectCache: number | null = null;

async function state() {
  const self = await api(`/actions/runs/${runId}`);
  const runs = (await api(`/actions/workflows/${self.workflow_id}/runs?per_page=10`)).workflow_runs as any[];
  const newer = runs.find((r) => r.id !== runId && WAITING.has(r.status) && Date.parse(r.created_at) > Date.parse(self.created_at));
  if (lastCollectCache !== null) return { newer, lastCollect: lastCollectCache };
  // 収集ジョブ（"collect" または "… / collect"）の開始時刻の最新。
  // push のたびに順番待ちの実行が入れ替わり、取り消された実行（ジョブなし）が並ぶので、直近 10 実行をすべて見る
  let lastCollect = 0;
  for (const r of runs) {
    // 1 実行のジョブは最大 111 個（22 回 × 5 + plan）なので 2 ページ目まで見る
    const jobs: any[] = [];
    for (let page = 1; page <= 2; page++) {
      const got = (await api(`/actions/runs/${r.id}/jobs?per_page=100&page=${page}&filter=latest`)).jobs as any[];
      jobs.push(...got);
      if (got.length < 100) break;
    }
    for (const j of jobs) {
      if (!/(^|\/ )collect$/.test(j.name) || !j.started_at || j.conclusion === 'skipped') continue;
      lastCollect = Math.max(lastCollect, Date.parse(j.started_at));
    }
  }
  lastCollectCache = lastCollect;
  return { newer, lastCollect };
}

if (!Number.isFinite(runStarted) || runStarted <= 0) throw new Error('RUN_STARTED is not set');
// やり直しても GitHub API が使えない時は、この回を見送る（前回の収集時刻が分からないまま収集すると 15 分の間隔を守れないため）。
// 実行全体を失敗にはせず、次の回でまた調べる
process.on('uncaughtException', (e) => {
  console.log(`::warning::GitHub API が使えないので、この回は見送ります: ${e instanceof Error ? e.message : e}`);
  out(false, 'GitHub API が使えない');
});
for (;;) {
  const now = Date.now();
  if (now - runStarted > budgetMs) out(false, `この実行の持ち時間 ${budgetMs / 60_000} 分を過ぎた`);
  const { newer, lastCollect } = await state();
  if (newer) out(false, `新しい実行 #${newer.run_number} (${newer.status}) に引き継ぐ`);
  const due = lastCollect + intervalMs;
  if (now >= due) out(true, `前回の収集開始 ${lastCollect ? new Date(lastCollect).toISOString() : 'なし'} から ${Math.round((now - lastCollect) / 60_000)} 分`);
  if (due - runStarted > budgetMs) out(false, `次の収集時刻 ${new Date(due).toISOString()} が持ち時間の外`);
  console.log(`待機中: 次の収集は ${new Date(due).toISOString()}（あと ${Math.ceil((due - now) / 1000)} 秒）`);
  await sleep(Math.min(POLL_MS, due - now));
}
