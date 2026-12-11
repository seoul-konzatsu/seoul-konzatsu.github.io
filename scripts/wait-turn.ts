// 収集・配信の「回」を始めてよいかを決める（GitHub Actions 専用、外部パッケージなし）。
//
// - 直前の収集（どの実行のものでも）の開始から 15 分たつまで待つ → ソウル市 API は 15 分に 1 回まで
// - 待っている間に、このワークフローの新しい実行が来ていたら go=false で終了 → 新しい実行に引き継ぐ
// - この実行の開始から budget 分を過ぎたら、新しい回は始めない
//
// 環境変数: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_OUTPUT,
//           RUN_STARTED (この実行の開始 epoch 秒), INTERVAL_MIN (既定 15), BUDGET_MIN (既定 110)
import { appendFileSync } from 'node:fs';

const env = process.env;
const repo = env.GITHUB_REPOSITORY!;
const runId = Number(env.GITHUB_RUN_ID);
const intervalMs = Number(env.INTERVAL_MIN ?? 15) * 60_000;
const budgetMs = Number(env.BUDGET_MIN ?? 110) * 60_000;
const runStarted = Number(env.RUN_STARTED) * 1000;
const POLL_MS = 30_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(path: string): Promise<any> {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${path}`);
  return res.json();
}

function out(go: boolean, reason: string) {
  console.log(`go=${go}: ${reason}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `go=${go}\n`);
  process.exit(0);
}

const WAITING = new Set(['queued', 'pending', 'waiting', 'requested', 'in_progress']);

async function state() {
  const self = await api(`/actions/runs/${runId}`);
  const runs = (await api(`/actions/workflows/${self.workflow_id}/runs?per_page=10`)).workflow_runs as any[];
  const newer = runs.find((r) => r.id !== runId && WAITING.has(r.status) && Date.parse(r.created_at) > Date.parse(self.created_at));
  // 収集ジョブ（"collect" または "… / collect"）の開始時刻の最新
  let lastCollect = 0;
  for (const r of runs.slice(0, 4)) {
    const jobs = (await api(`/actions/runs/${r.id}/jobs?per_page=100&filter=latest`)).jobs as any[];
    for (const j of jobs) {
      if (!/(^|\/ )collect$/.test(j.name) || !j.started_at || j.conclusion === 'skipped') continue;
      lastCollect = Math.max(lastCollect, Date.parse(j.started_at));
    }
  }
  return { newer, lastCollect };
}

if (!Number.isFinite(runStarted) || runStarted <= 0) throw new Error('RUN_STARTED is not set');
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
