import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Map as MlMap, NavigationControl, GeolocateControl, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AREAS, AREA_BY_CODE } from '../../shared/areas.ts';
import type { AppData } from '../app.tsx';
import { MAP_OFFSETS, outlook, pointAt, type Offset, type Point } from '../lib/data.ts';
import { fmtHM, normalizeQuery } from '../lib/format.ts';
import { LEVELS, NEUTRAL } from '../lib/levels.ts';
import { matchArea } from '../lib/search.ts';
import { t } from '../i18n/index.ts';
import { POPULAR_RANK } from '../lib/popular.ts';
import { useSaved } from '../lib/saved.ts';
import { MapTimeBar } from '../components/TimeTabs.tsx';
import { StatusLabel } from '../components/StatusBadge.tsx';
import { AreaRow } from '../components/AreaRow.tsx';
import { IconChevronRight, IconSearch } from '../components/Icons.tsx';

// v6 は Worker を import.meta.url から探すため、バンドル後の URL を明示する
setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

type Geo = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { code: string; cx: number; cy: number }>;

function bboxArea(g: GeoJSON.Polygon | GeoJSON.MultiPolygon): number {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of polys)
    for (const [x, y] of p[0]) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  return (x1 - x0) * (y1 - y0);
}

let geoCache: Promise<Geo> | null = null;
function loadGeo(): Promise<Geo> {
  geoCache ??= fetch(`${import.meta.env.BASE_URL}data/areas.geojson`)
    .then((r) => r.json() as Promise<Geo>)
    .then((g) => {
      g.features.sort((a, b) => bboxArea(b.geometry) - bboxArea(a.geometry)); // 小さい領域を上に
      return g;
    });
  return geoCache;
}

const colorOf = (p: Point | undefined) => (p && p.state === 'ok' && p.lvl !== null ? LEVELS[p.lvl].color : NEUTRAL.color);

/** 吹き出しの背景（伸縮する白い角丸） */
function bubbleImage(): { data: ImageData; opts: object } {
  const S = 2;
  const w = 40 * S;
  const c = document.createElement('canvas');
  c.width = c.height = w;
  const ctx = c.getContext('2d')!;
  const pad = 3 * S;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, w - pad * 2, 6 * S);
  ctx.fill();
  ctx.strokeStyle = '#C9CCC4';
  ctx.lineWidth = S;
  ctx.stroke();
  return {
    data: ctx.getImageData(0, 0, w, w),
    opts: { pixelRatio: S, stretchX: [[17 * S, 23 * S]], stretchY: [[17 * S, 23 * S]], content: [10 * S, 7 * S, 30 * S, 33 * S] },
  };
}

type Sort = 'pop' | 'calm' | 'near' | 'saved';
const SORTS: Sort[] = ['pop', 'calm', 'near', 'saved'];

export function MapView({ data, offset, setOffset, focus }: { data: AppData; offset: Offset; setOffset: (o: Offset) => void; focus?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const geo = useRef<Geo | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(focus ?? null);
  const [playing, setPlaying] = useState(false);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('pop');
  const [me, setMe] = useState<[number, number] | null>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [sheetFull, setSheetFull] = useState(false);
  const saved = useSaved();

  const now = Date.now();
  const points = useMemo(() => {
    const m = new Map<string, Point>();
    for (const a of AREAS) m.set(a.code, pointAt(data.byCode.get(a.code), offset, now));
    return m;
  }, [data, offset, now - (now % 60000)]);

  const fillExpr = useMemo((): ExpressionSpecification => {
    const pairs: string[] = [];
    for (const [code, p] of points) pairs.push(code, colorOf(p));
    return ['match', ['get', 'code'], ...pairs, NEUTRAL.color] as unknown as ExpressionSpecification;
  }, [points]);

  // ---- 地図の初期化 ----
  useEffect(() => {
    if (!el.current) return;
    const m = new MlMap({
      container: el.current,
      style: STYLE_URL,
      center: [126.99, 37.55],
      zoom: 11,
      minZoom: 9.5,
      maxZoom: 17,
      maxBounds: [
        [126.55, 37.3],
        [127.4, 37.8],
      ],
      attributionControl: { compact: true },
    });
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    const gl = new GeolocateControl({ positionOptions: { enableHighAccuracy: false }, trackUserLocation: false });
    gl.on('geolocate', (e) => setMe([e.coords.longitude, e.coords.latitude]));
    m.addControl(gl, 'top-right');
    m.on('error', (e) => {
      if (!m.loaded() && (e as any)?.error?.status) setFailed(true);
    });

    m.on('load', async () => {
      const layers = m.getStyle().layers ?? [];
      // 背景地図の文字（中国語・ハングルの混在や文字化け）は出さず、121か所のラベルだけにする
      for (const layer of layers) {
        if (layer.type === 'symbol') m.setLayoutProperty(layer.id, 'visibility', 'none');
      }
      const g = await loadGeo();
      geo.current = g;
      const firstSymbol = layers.find((l) => l.type === 'symbol')?.id;
      m.addSource('areas', { type: 'geojson', data: g });
      m.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: { 'fill-color': NEUTRAL.color, 'fill-opacity': 0.55 } }, firstSymbol);
      m.addLayer(
        {
          id: 'areas-line',
          type: 'line',
          source: 'areas',
          paint: { 'line-color': '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 14, 2] },
        },
        firstSymbol,
      );
      m.addLayer({ id: 'areas-sel', type: 'line', source: 'areas', filter: ['==', ['get', 'code'], ''], paint: { 'line-color': '#222822', 'line-width': 2.5 } });

      // 名前の吹き出し（人気順に優先表示。重なるものは自動で間引かれる）
      const b = bubbleImage();
      m.addImage('bubble', b.data, b.opts as any);
      m.addSource('labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      const labelLayout = {
        'text-field': ['format', '● ', { 'text-color': ['get', 'color'], 'font-scale': 1.1 }, ['get', 'name'], { 'text-color': '#222822' }],
        'text-font': ['Noto Sans Bold'],
        'text-size': 13.5,
        'icon-image': 'bubble',
        'icon-text-fit': 'both',
        'symbol-sort-key': ['get', 'rank'],
        'text-padding': 2,
      } as any;
      m.addLayer({ id: 'labels-pop', type: 'symbol', source: 'labels', filter: ['<', ['get', 'rank'], 20], layout: labelLayout });
      m.addLayer({ id: 'labels-all', type: 'symbol', source: 'labels', minzoom: 12.5, filter: ['>=', ['get', 'rank'], 20], layout: labelLayout });

      const pick = (code: string | undefined) => code && setSelected(code);
      m.on('click', 'labels-pop', (e) => pick(e.features?.[0]?.properties?.code));
      m.on('click', 'labels-all', (e) => pick(e.features?.[0]?.properties?.code));
      m.on('click', (e) => {
        if (m.queryRenderedFeatures(e.point, { layers: ['labels-pop', 'labels-all'] }).length) return;
        const fs = m.queryRenderedFeatures(e.point, { layers: ['areas-fill'] });
        if (!fs.length) return setSelected(null);
        const best = fs.reduce((a, c) => (bboxArea(a.geometry as GeoJSON.Polygon) <= bboxArea(c.geometry as GeoJSON.Polygon) ? a : c));
        setSelected(best.properties?.code ?? null);
      });
      for (const id of ['areas-fill', 'labels-pop', 'labels-all']) {
        m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
      }
      setReady(true);
    });
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // 色と吹き出しの更新（地図・リスト・ホームで同じ時間）
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !geo.current) return;
    m.setPaintProperty('areas-fill', 'fill-color', fillExpr);
    (m.getSource('labels') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: geo.current.features.map((f) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [f.properties.cx, f.properties.cy] },
        properties: {
          code: f.properties.code,
          name: AREA_BY_CODE[f.properties.code]?.short ?? f.properties.code,
          color: colorOf(points.get(f.properties.code)),
          rank: POPULAR_RANK[f.properties.code] ?? 100,
        },
      })),
    });
  }, [ready, fillExpr, points]);

  // 選択
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    m.setFilter('areas-sel', ['==', ['get', 'code'], selected ?? '']);
    if (selected) {
      const f = geo.current?.features.find((x) => x.properties.code === selected);
      if (f) m.easeTo({ center: [f.properties.cx, f.properties.cy], zoom: Math.max(m.getZoom(), 13), duration: 600, offset: [0, -60] });
      setSheetFull(false);
    }
  }, [ready, selected]);

  // 再生（いま → +12h を順に表示して止まる）
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const i = MAP_OFFSETS.indexOf(offset);
      if (i >= MAP_OFFSETS.length - 1) return setPlaying(false);
      setOffset(MAP_OFFSETS[i + 1]);
    }, 1300);
    return () => clearInterval(id);
  }, [playing, offset]);

  // 近い順: 位置情報は「近い順」を押した時だけ求める（許可しなくても使える）
  function chooseSort(s: Sort) {
    setSort(s);
    setGeoMsg(null);
    if (s === 'near' && !me) {
      if (!navigator.geolocation) return setGeoMsg(t('map.geo.unsupported'));
      setGeoMsg(t('map.geo.checking'));
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setMe([pos.coords.longitude, pos.coords.latitude]);
          setGeoMsg(null);
        },
        () => setGeoMsg(t('map.geo.denied')),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    }
  }

  const nq = normalizeQuery(q);
  const centers = useMemo(
    () => new Map(geo.current?.features.map((f) => [f.properties.code, [f.properties.cx, f.properties.cy] as [number, number]]) ?? []),
    [ready],
  );
  const list = useMemo(() => {
    let items = nq ? AREAS.filter(matchArea(nq)) : [...AREAS];
    if (sort === 'saved') items = items.filter((m) => saved.includes(m.code));
    const rank = (c: string) => POPULAR_RANK[c] ?? 100;
    const lv = (c: string) => points.get(c)?.lvl ?? 9;
    const dist = (c: string) => {
      const p = centers.get(c);
      if (!p || !me) return Infinity;
      const kx = Math.cos((me[1] * Math.PI) / 180);
      return Math.hypot((p[0] - me[0]) * kx, p[1] - me[1]);
    };
    return items.sort((a, b) => {
      if (sort === 'calm') return lv(a.code) - lv(b.code) || rank(a.code) - rank(b.code);
      if (sort === 'near' && me) return dist(a.code) - dist(b.code);
      return rank(a.code) - rank(b.code) || a.code.localeCompare(b.code);
    });
  }, [nq, sort, saved, points, me, centers]);

  const sel = selected ? AREA_BY_CODE[selected] : null;
  const selP = selected ? points.get(selected) : null;

  return (
    <main class="mapv">
      <header class="mapv-head">
        <div class="mapv-title">
          <h1>{t('nav.map')}</h1>
          <span class="asof num">{t('time.lastUpdatedShort', { hm: fmtHM(data.snap.updatedAt) })}</span>
        </div>
        <label class="search search-sm">
          <IconSearch size={20} />
          <input
            type="search"
            value={q}
            placeholder={t('map.searchPlaceholder')}
            aria-label={t('map.searchAria')}
            onInput={(e) => {
              setQ((e.target as HTMLInputElement).value);
              setSheetFull(true);
            }}
          />
        </label>
      </header>

      <div class="mapv-body">
        <div ref={el} class="mapv-map" />
        <ul class="mapv-legend" aria-label={t('map.legend')}>
          {LEVELS.map((l) => (
            <li key={l.lvl}>
              <i style={{ background: l.color }} />
              {l.label}
            </li>
          ))}
          <li>
            <i style={{ background: NEUTRAL.color }} />
            {t('level.none')}
          </li>
        </ul>
        {failed && <div class="mapv-error">{t('map.loadFailed')}</div>}

        <div class={sheetFull ? 'mapv-float hidden' : 'mapv-float'}>
          {sel && selP && (
            <a class="selcard" href={`#/a/${sel.code}`}>
              <span class="selcard-main">
                <span class="selcard-name">
                  <b>{sel.short}</b>
                  {sel.yomi && <small>{sel.yomi}</small>}
                </span>
                <span class="selcard-hint">{outlook(data.byCode.get(sel.code), selP)}</span>
              </span>
              <StatusLabel p={selP} />
              <IconChevronRight />
            </a>
          )}
          <MapTimeBar
            value={offset}
            onChange={(v) => {
              setPlaying(false);
              setOffset(v);
            }}
            playing={playing}
            onTogglePlay={() => {
              if (!playing && offset === 12) setOffset(0);
              setPlaying(!playing);
            }}
          />
        </div>

        <BottomSheet full={sheetFull} setFull={setSheetFull}>
          <div class="utabs" role="group" aria-label={t('map.sort.aria')}>
            {SORTS.map((s) => (
              <button key={s} class={sort === s ? 'on' : ''} aria-pressed={sort === s} onClick={() => chooseSort(s)}>
                {t(`map.sort.${s}`)}
              </button>
            ))}
          </div>
          {geoMsg && <p class="sheet-note">{geoMsg}</p>}
          <ul class="rows">
            {list.length === 0 && <li class="empty">{sort === 'saved' ? t('map.noSaved') : t('map.noMatch')}</li>}
            {list.map((m) => (
              <AreaRow key={m.code} code={m.code} area={data.byCode.get(m.code)} offset={offset} />
            ))}
          </ul>
          <p class="foot">
            {t('source.full')}
            <br />
            {t('source.terms')}
            <br />
            {t('source.popNote')}
            <br />
            {t('time.lastUpdated', { hm: fmtHM(data.snap.updatedAt) })}
            <br />
            {t('app.copyright')}
          </p>
        </BottomSheet>
      </div>
    </main>
  );
}

/** 下から引き上げるリスト。ハンドルをドラッグ / タップで開閉 */
function BottomSheet({ full, setFull, children }: { full: boolean; setFull: (v: boolean) => void; children: preact.ComponentChildren }) {
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  const [dy, setDy] = useState(0);

  function down(e: PointerEvent) {
    drag.current = { y: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!drag.current) return;
    const d = e.clientY - drag.current.y;
    if (Math.abs(d) > 4) drag.current.moved = true;
    setDy(d);
  }
  function up() {
    if (!drag.current) return;
    const { moved } = drag.current;
    drag.current = null;
    if (!moved) setFull(!full);
    else if (dy < -40) setFull(true);
    else if (dy > 40) setFull(false);
    setDy(0);
  }

  return (
    <div class={full ? 'msheet full' : 'msheet'} style={dy ? { transform: `translateY(calc(var(--sheet-y) + ${dy}px))`, transition: 'none' } : undefined}>
      <div
        class="msheet-handle"
        role="button"
        tabIndex={0}
        aria-label={full ? t('map.closeList') : t('map.openList')}
        aria-expanded={full}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setFull(!full)}
      >
        <i />
      </div>
      <div class="msheet-body">{children}</div>
    </div>
  );
}
