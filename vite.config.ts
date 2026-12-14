import { defineConfig, loadEnv, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { collect, merge, CollectError } from './shared/collect.ts';
import { AREA_CODES } from './shared/areas.ts';
import { validateSnapshot } from './shared/validate.ts';
import type { Snapshot } from './shared/types.ts';

/** 開発・ローカル確認用: 手元にデータが無い時は、実際のサイトの公開データ（静的 JSON）を代わりに返す */
const LIVE_SITE = 'https://seoul-konzatsu.github.io/';
const DATA_FILES = ['latest.json', 'toilets.json', 'events.json'];
type Res = { statusCode: number; setHeader(k: string, v: string): void; end(b?: string | Buffer): void };
async function sendLive(res: Res, name: string, siteUrl: string) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  try {
    const r = await fetch(`${siteUrl}data/${name}?t=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    res.setHeader('x-data-source', 'live-site');
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: `LIVE_FETCH_FAILED: ${e instanceof Error ? e.message : e}` }));
  }
}

/**
 * vite preview（ローカルで配信物を確かめる時）: dist/data に無いデータは実際のサイトの公開データを返す。
 * vite build には関係しない（配信物は変わらない）。
 */
function previewLiveData(siteUrl: string): Plugin {
  return {
    name: 'preview-live-data',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? '').split('?')[0].replace(/^.*\/data\//, '');
        if (!(req.url ?? '').includes('/data/') || !DATA_FILES.includes(name) || existsSync(`dist/data/${name}`)) return next();
        void sendLive(res, name, siteUrl);
      });
    },
  };
}

/**
 * ローカル開発用: 本番（GitHub Actions → Pages）と同じ形の /data/latest.json を返す。
 * 取得方法も本番と同じ（同時 3 件・間隔 300ms）。認証キーはこの Node プロセスでだけ使う。
 */
function localData(apiKey: string, siteUrl: string): Plugin {
  const TTL = 15 * 60 * 1000;
  const CACHE_FILE = '.cache/latest.json';
  let snap: Snapshot | null = null;
  let inflight: Promise<Snapshot> | null = null;
  let lastError: string | null = null;

  if (existsSync(CACHE_FILE)) {
    try {
      const c = JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
      if (!validateSnapshot(c).length) snap = c;
    } catch {
      /* ignore */
    }
  }

  async function refresh(): Promise<Snapshot> {
    const t0 = Date.now();
    const { areas, failed, errors, requests } = await collect(apiKey, AREA_CODES);
    const s = merge(areas, failed, snap, AREA_CODES);
    mkdirSync('.cache', { recursive: true });
    writeFileSync(CACHE_FILE, JSON.stringify(s));
    console.log(
      `[data] ${areas.length}/${AREA_CODES.length} エリア取得・${requests} リクエスト (${((Date.now() - t0) / 1000).toFixed(1)}s)` +
        (failed.length ? `  失敗: ${errors.slice(0, 5).join(', ')}` : ''),
    );
    return s;
  }

  function ensureFresh(): Promise<Snapshot> | null {
    const stale = !snap || Date.now() - Date.parse(snap.updatedAt) > TTL;
    if (stale && !inflight) {
      inflight = refresh()
        .then((s) => {
          snap = s;
          lastError = null;
          return s;
        })
        .catch((e) => {
          lastError = e instanceof CollectError ? e.code : 'UNKNOWN';
          console.error(`[data] 取得失敗: ${e instanceof Error ? e.message : e}`);
          throw e;
        })
        .finally(() => {
          inflight = null;
        });
    }
    return inflight;
  }

  return {
    name: 'local-data',
    apply: 'serve',
    configureServer(server) {
      if (!apiKey) console.warn('\n[data] SEOUL_API_KEY が .env にありません。\n');
      else ensureFresh()?.catch(() => {});
      // トイレのデータ: ローカルでは npm run toilets で作った .cache/toilets/toilets.json を返す
      server.middlewares.use('/data/toilets.json', (_req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8');
        const f = '.cache/toilets/toilets.json';
        // 手元に無ければ実際のサイトの公開データ
        if (!existsSync(f)) return void sendLive(res, 'toilets.json', siteUrl);
        res.end(readFileSync(f));
      });
      // 予定のデータ: ローカルでは node scripts/collect-events.ts .cache/events/events.json で作ったものを返す
      server.middlewares.use('/data/events.json', (_req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8');
        const f = '.cache/events/events.json';
        if (!existsSync(f)) return void sendLive(res, 'events.json', siteUrl);
        res.end(readFileSync(f));
      });
      server.middlewares.use('/data/latest.json', async (_req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        // キーが無い・取得に失敗した時は実際のサイトの公開データ
        if (!apiKey) return void sendLive(res, 'latest.json', siteUrl);
        const p = ensureFresh();
        if (!snap && p) await p.catch(() => {});
        if (!snap) {
          console.warn(`[data] ${lastError ?? 'UNAVAILABLE'}: 実際のサイトの公開データを返します`);
          return void sendLive(res, 'latest.json', siteUrl);
        }
        res.end(JSON.stringify(snap));
      });
    },
  };
}

/**
 * 配信物にソースマップへの参照を残さない。
 * MapLibre の worker（?url で読み込むファイル）は末尾に sourceMappingURL コメントを持つが、
 * .map 本体は配信しないので、コメントも消す。
 */
function stripSourceMapComments(): Plugin {
  const RE = /\n?\/\/[#@] sourceMappingURL=[^\n]*\s*$/;
  return {
    name: 'strip-sourcemap-comments',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      for (const f of Object.values(bundle)) {
        if (!/\.(m?js|css)$/.test(f.fileName)) continue;
        if (f.type === 'chunk') f.code = f.code.replace(RE, '\n');
        else {
          const src = typeof f.source === 'string' ? f.source : new TextDecoder().decode(f.source);
          if (RE.test(src)) f.source = src.replace(RE, '\n');
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // GitHub Pages の公開パス（組織サイトなら "/"、プロジェクトサイトなら "/<repo>/"）
    base: env.BASE_PATH || '/',
    plugins: [
      localData(env.SEOUL_API_KEY ?? '', env.LIVE_DATA_URL || LIVE_SITE),
      previewLiveData(env.LIVE_DATA_URL || LIVE_SITE),
      stripSourceMapComments(),
      preact(),
      VitePWA({
        registerType: 'autoUpdate',
        // 登録は src/lib/sw.ts で行う（失敗しても画面に影響しないよう、エラーを拾う）
        injectRegister: false,
        includeAssets: ['icons/*.png', 'icons/*.svg', 'mascot.svg', 'qr.svg'],
        manifest: {
          name: 'あなたの「ソウル」メイト',
          short_name: 'ソウルメイト',
          description: 'ソウル旅行のおともに。いまの混雑と予報、近くのトイレ、住所の韓国語変換、エリアの予定。',
          lang: 'ja',
          start_url: '.',
          scope: '.',
          display: 'standalone',
          background_color: '#F7F8F5',
          theme_color: '#1F4D3A',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,mjs,css,html,svg,png,geojson}'],
          // 共有用の画像はアプリでは使わないので端末に保存しない
          globIgnores: ['og.png'],
          navigateFallbackDenylist: [/\/data\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.endsWith('/data/latest.json'),
              handler: 'NetworkFirst',
              options: { cacheName: 'snapshot', networkTimeoutSeconds: 6, expiration: { maxEntries: 2 } },
            },
            {
              // トイレのデータ（1 日 1 回更新）: 一度読んだら通信が悪くても使えるように
              urlPattern: ({ url }) => url.pathname.endsWith('/data/toilets.json'),
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'toilets', expiration: { maxEntries: 1 } },
            },
            {
              // 予定のデータ（3 時間ごと）: 新しいものを優先。通信が悪い時だけ前に読んだもの（古ければ画面側で出さない）
              urlPattern: ({ url }) => url.pathname.endsWith('/data/events.json'),
              handler: 'NetworkFirst',
              options: { cacheName: 'events', networkTimeoutSeconds: 6, expiration: { maxEntries: 1 } },
            },
            {
              urlPattern: ({ request }) => request.destination === 'font',
              handler: 'CacheFirst',
              options: { cacheName: 'fonts', expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 365 } },
            },
          ],
        },
      }),
    ],
    server: { port: 5173, strictPort: true },
    build: { target: 'es2022', sourcemap: false },
  };
});
