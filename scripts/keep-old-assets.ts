// 配信する dist に、いま公開中（＝直前の配信）の JS・CSS などを足して、最低 24 時間残す。
//
// なぜ: GitHub Pages は index.html と sw.js を CDN で最大 10 分キャッシュする（max-age=600）。
// 新しい版を配信すると古いファイルは消えるので、古い index.html を開いたままの人が
// 「地図」を押すと消えた assets/MapView-xxxx.js を読みに行って 404 → 真っ白になる。
// 古い sw.js も、消えた workbox-xxxx.js を読みに行って Service Worker の登録に失敗する。
//
// やること:
//   1. 公開中の sw.js が事前保存しているファイル（assets/ と workbox-*.js）を「直前の版のファイル」とする
//   2. 公開中の assets-keep.json（前回までに残したファイルと、残し始めた時刻）も読む
//   3. 今回の dist に無いもののうち、残し始めてから 24 時間たっていないものを公開中のサイトから取って dist に入れる
//   4. dist/assets-keep.json を書く（次の配信で使う）
// 公開中のサイトから取れなかったファイルは警告だけ出して飛ばす（配信は止めない）。
//
// 使い方: node scripts/keep-old-assets.ts <dist> <公開中のサイトの URL（末尾 /）>

import { existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [dist, site] = process.argv.slice(2);
if (!dist || !site?.endsWith('/')) {
  console.error('使い方: node scripts/keep-old-assets.ts <dist> <https://…/>');
  process.exit(1);
}

const KEEP_MS = 24 * 60 * 60 * 1000;
const now = Date.now();

type Keep = Record<string, string>; // ファイル（サイトのルートからの相対パス）→ 残し始めた時刻（ISO）

/** 残す対象にしてよいファイル名（それ以外は取りに行かない） */
const SAFE = /^(assets\/[\w.-]+\.(js|mjs|css)|workbox-[\w-]+\.js|registerSW\.js)$/;

async function get(path: string): Promise<Response | null> {
  try {
    const r = await fetch(site + path, { signal: AbortSignal.timeout(30_000) });
    return r.ok ? r : null;
  } catch {
    return null;
  }
}

/** いま dist にあるファイル（assets/ とルートの workbox-*.js・registerSW.js） */
function current(): Set<string> {
  const s = new Set<string>();
  const a = join(dist, 'assets');
  if (existsSync(a)) for (const f of readdirSync(a)) s.add(`assets/${f}`);
  for (const f of readdirSync(dist)) if (/^(workbox-[\w-]+|registerSW)\.js$/.test(f)) s.add(f);
  return s;
}

const have = current();

// 1. 直前の版のファイル（公開中の sw.js の事前保存リスト＋sw.js が読む workbox-*.js）
const prev = new Set<string>();
const sw = await get('sw.js');
if (sw) {
  const text = await sw.text();
  for (const m of text.matchAll(/url:"([^"]+)"/g)) if (SAFE.test(m[1])) prev.add(m[1]);
  for (const m of text.matchAll(/["'(./]*(workbox-[\w-]+)["')]/g)) prev.add(`${m[1].replace(/\.js$/, '')}.js`);
} else console.log('::warning::公開中の sw.js を読めませんでした（初回の配信なら問題なし）');

// 2. 前回までに残したもの
let oldKeep: Keep = {};
const k = await get('assets-keep.json');
if (k) {
  try {
    oldKeep = await k.json();
  } catch {
    oldKeep = {};
  }
}

// 3. 今回の dist に無くて、24 時間以内のものを取ってくる
const keep: Keep = {};
for (const f of prev) if (!have.has(f)) keep[f] = oldKeep[f] ?? new Date(now).toISOString();
for (const [f, since] of Object.entries(oldKeep)) {
  if (have.has(f) || keep[f] || !SAFE.test(f)) continue;
  if (now - Date.parse(since) < KEEP_MS) keep[f] = since;
}

let ok = 0;
let bytes = 0;
const failed: string[] = [];
for (const f of Object.keys(keep)) {
  const r = await get(f);
  if (!r) {
    failed.push(f);
    delete keep[f];
    continue;
  }
  const buf = Buffer.from(await r.arrayBuffer());
  mkdirSync(dirname(join(dist, f)), { recursive: true });
  writeFileSync(join(dist, f), buf);
  ok++;
  bytes += buf.length;
}
writeFileSync(join(dist, 'assets-keep.json'), JSON.stringify(keep, null, 1));

console.log(`直前の版のファイル ${prev.size} 件・今回の版と同じ ${[...prev].filter((f) => have.has(f)).length} 件`);
console.log(`残したファイル ${ok} 件（${Math.round(bytes / 1024)} KB）: ${Object.keys(keep).join(', ') || 'なし'}`);
if (failed.length) console.log(`::warning::取れなかったファイル（飛ばした）: ${failed.join(', ')}`);
