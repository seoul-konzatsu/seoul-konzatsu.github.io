import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Suspense } from 'preact/compat';
import { lazyView } from './lib/reload.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import type { AreaNow, Snapshot } from '../shared/types.ts';
import { DataError, loadSnapshot, SITE_DELAY_MS } from './lib/data.ts';
import { fmtHM } from './lib/format.ts';
import { countNav, parseHash, type Route } from './lib/nav.ts';
import { HomeView } from './views/HomeView.tsx';
import { DetailView } from './views/DetailView.tsx';
import { ShareView } from './views/ShareView.tsx';
import { TaxiView } from './views/TaxiView.tsx';
import { LicensesView } from './views/LicensesView.tsx';
import { MyView } from './views/MyView.tsx';
import { Header } from './components/Header.tsx';
import { TabBar } from './components/TabBar.tsx';
import { t } from './i18n/index.ts';

const MapView = lazyView(() => import('./views/MapView.tsx').then((m) => m.MapView));
// 住所変換のデータ（約 33 KB）は貼り付け画面を開いたときだけ読む（同じサイトのファイル。Service Worker が先に保存する）
const ToiletView = lazyView(() => import('./views/ToiletView.tsx').then((m) => m.ToiletView));
const NaverPasteView = lazyView(() => import('./views/NaverPasteView.tsx').then((m) => m.NaverPasteView));

const REFRESH_MS = 5 * 60 * 1000;

export interface AppData {
  snap: Snapshot;
  byCode: Map<string, AreaNow>;
  /** 最新の観測時刻 */
  observedAt: string;
}

/** 混雑データが無くても開ける画面（韓国語で見せる・マイ行き先） */
const OFFLINE_OK: Route['name'][] = ['taxiPlace', 'my', 'naverPaste', 'toilet', 'licenses'];

export function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now);
  const lastLoad = useRef(0);

  useEffect(() => {
    const on = () => {
      countNav();
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const s = await loadSnapshot();
      setSnap(s);
      lastLoad.current = Date.now();
      setError(null);
    } catch (e) {
      setError(e instanceof DataError ? e.code : 'UNKNOWN');
    } finally {
      setLoading(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    reload();
    const id = setInterval(reload, REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const vis = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > REFRESH_MS) reload();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      clearInterval(tick);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [reload]);

  const data = useMemo<AppData | null>(() => {
    if (!snap) return null;
    return {
      snap,
      byCode: new Map(snap.areas.map((a) => [a.code, a])),
      observedAt: snap.areas.reduce((m, a) => (a.t > m ? a.t : m), ''),
    };
  }, [snap]);

  let body;
  if (route.name === 'taxiPlace') body = <TaxiView placeId={route.id} />;
  else if (route.name === 'my') body = <MyView />;
  else if (route.name === 'licenses') body = <LicensesView />;
  else if (route.name === 'toilet')
    body = (
      <ErrorBoundary><Suspense fallback={<div class="status"><div class="spinner" /></div>}>
        <ToiletView />
      </Suspense></ErrorBoundary>
    );
  else if (route.name === 'naverPaste')
    body = (
      <ErrorBoundary><Suspense fallback={<div class="status"><div class="spinner" /></div>}>
        <NaverPasteView />
      </Suspense></ErrorBoundary>
    );
  else if (!data) body = <Status loading={loading} onRetry={reload} />;
  else if (route.name === 'area') body = <DetailView code={route.code} data={data} now={now} />;
  else if (route.name === 'share') body = <ShareView code={route.code} data={data} now={now} />;
  else if (route.name === 'map')
    body = (
      <ErrorBoundary><Suspense fallback={<div class="status"><div class="spinner" /></div>}>
        <MapView data={data} now={now} />
      </Suspense></ErrorBoundary>
    );
  else body = <HomeView data={data} now={now} />;

  const showBanners = data && !OFFLINE_OK.includes(route.name);
  // 「韓国語で見せる」はヘッダー・タブバーなしの全画面
  const full = route.name === 'taxiPlace';
  return (
    <div class={`phone route-${route.name}`}>
      {showBanners && error && <div class="banner" role="status">{t('status.staleBanner')}</div>}
      {showBanners && !error && now - Date.parse(data.snap.updatedAt) > SITE_DELAY_MS && (
        <div class="banner" role="status">
          {t('state.siteDelayed', { hm: fmtHM(data.snap.updatedAt) })}
        </div>
      )}
      {body}
      {!full && <TabBar route={route.name} />}
      {!full && route.name !== 'map' && <PcSide />}
    </div>
  );
}

/** PC（幅 1024px 以上）だけ: 右側にカッチと、スマホで開くための QR コード（CSS で出し分け） */
function PcSide() {
  const url = 'https://seoul-konzatsu.github.io/';
  return (
    <aside class="pc-side" aria-label={t('pc.phone')}>
      <img src={`${import.meta.env.BASE_URL}mascot.svg`} width={72} height={66} alt={t('app.mascotAlt')} />
      <p>{t('pc.phone')}</p>
      <img class="pc-qr" src={`${import.meta.env.BASE_URL}qr.svg`} width={128} height={128} alt={t('pc.qrAlt', { url })} loading="lazy" />
    </aside>
  );
}

function Status({ loading, onRetry }: { loading: boolean; onRetry: () => void }) {
  return (
    <div class="page">
      <Header />
      <main class="main">
        <div class="status" role="status">
          {loading ? (
            <>
              <div class="spinner" />
              <p>{t('state.stale')}</p>
              <small>{t('status.loading')}</small>
            </>
          ) : (
            <>
              <p>{t('status.failed')}</p>
              <small>{t('status.failedNote')}</small>
              <button class="btn btn-ghost" onClick={onRetry}>
                {t('status.retry')}
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
