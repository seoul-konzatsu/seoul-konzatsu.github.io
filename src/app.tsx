import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { lazy, Suspense } from 'preact/compat';
import type { AreaNow, Snapshot } from '../shared/types.ts';
import { DataError, loadSnapshot, SITE_DELAY_MS, type Offset } from './lib/data.ts';
import { fmtHM } from './lib/format.ts';
import { HomeView } from './views/HomeView.tsx';
import { DetailView } from './views/DetailView.tsx';
import { SavedView } from './views/SavedView.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { t } from './i18n/index.ts';

const MapView = lazy(() => import('./views/MapView.tsx').then((m) => ({ default: m.MapView })));

export type Route = { name: 'home' } | { name: 'map'; focus?: string } | { name: 'saved' } | { name: 'area'; code: string };

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [seg, arg] = h.split('/');
  if (seg === 'map') return { name: 'map', focus: arg && /^POI\d{3}$/.test(arg) ? arg : undefined };
  if (seg === 'saved') return { name: 'saved' };
  if (seg === 'a' && arg && /^POI\d{3}$/.test(arg)) return { name: 'area', code: arg };
  return { name: 'home' };
}

/** アプリ内で何回画面遷移したか（戻るボタンを history.back にするか判定） */
export let navDepth = 0;

const REFRESH_MS = 5 * 60 * 1000;

export interface AppData {
  snap: Snapshot;
  byCode: Map<string, AreaNow>;
  /** 最新の観測時刻 */
  observedAt: string;
}

export function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [offset, setOffset] = useState<Offset>(0);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [, tick] = useState(0);
  const lastLoad = useRef(0);

  useEffect(() => {
    const on = () => {
      navDepth++;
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
    }
  }, []);

  useEffect(() => {
    reload();
    const id = setInterval(reload, REFRESH_MS);
    const ag = setInterval(() => tick((n) => n + 1), 60_000);
    const vis = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > REFRESH_MS) reload();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      clearInterval(ag);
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
  if (!data) {
    body = <Status loading={loading} error={error} onRetry={reload} />;
  } else if (route.name === 'area') {
    body = <DetailView code={route.code} data={data} />;
  } else if (route.name === 'map') {
    body = (
      <Suspense fallback={<div class="status"><div class="spinner" /></div>}>
        <MapView data={data} offset={offset} setOffset={setOffset} focus={route.focus} />
      </Suspense>
    );
  } else if (route.name === 'saved') {
    body = <SavedView data={data} offset={offset} />;
  } else {
    body = <HomeView data={data} offset={offset} setOffset={setOffset} />;
  }

  return (
    <div class={`phone route-${route.name}`}>
      {data && error && <div class="banner">{t('status.staleBanner')}</div>}
      {data && !error && Date.now() - Date.parse(data.snap.updatedAt) > SITE_DELAY_MS && (
        <div class="banner">{t('state.siteDelayed', { hm: fmtHM(data.snap.updatedAt) })}</div>
      )}
      {body}
      {route.name !== 'area' && <BottomNav route={route} />}
    </div>
  );
}

function Status({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading && !error)
    return (
      <div class="status">
        <div class="spinner" />
        <p>{t('state.stale')}</p>
        <small>{t('status.loading')}</small>
      </div>
    );
  return (
    <div class="status">
      {error === 'NO_KEY' ? (
        <>
          <p>{t('status.noKey')}</p>
          <small>{t('status.noKeyNote')}</small>
        </>
      ) : error?.startsWith('INFO-100') ? (
        <>
          <p>{t('status.badKey')}</p>
          <small>{t('status.badKeyNote')}</small>
        </>
      ) : (
        <>
          <p>{t('status.failed')}</p>
          <small>{t('status.failedNote')}</small>
        </>
      )}
      <button class="btn btn-ghost" onClick={onRetry}>
        {t('status.retry')}
      </button>
    </div>
  );
}
