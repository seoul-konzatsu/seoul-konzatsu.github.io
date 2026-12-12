import { useEffect, useRef, useState } from 'preact/hooks';
import { Map as MlMap, Marker, NavigationControl, LngLatBounds, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AREAS, AREA_BY_CODE } from '../../shared/areas.ts';
import { regionOf, type RegionId } from '../../shared/regions.ts';
import { sortPopular } from '../../shared/popular.ts';
import type { AppData } from '../app.tsx';
import { pointNow } from '../lib/data.ts';
import { fmtHM } from '../lib/format.ts';
import { LEVELS, NEUTRAL } from '../lib/levels.ts';
import { Header } from '../components/Header.tsx';
import { RegionTabs, getRegion, setRegionGlobal } from '../components/RegionTabs.tsx';
import { LevelBadge } from '../components/Level.tsx';
import { IconChevronRight } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

// v6 は Worker を import.meta.url から探すため、バンドル後の URL を明示する
setWorkerUrl(workerUrl);

/** タブを選んだ時に画面に収める場所の数（定番順の上位） */
const TOP_N = 10;

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

type Centers = Record<string, [number, number]>;
let centersCache: Promise<Centers> | null = null;
function loadCenters(): Promise<Centers> {
  centersCache ??= fetch(`${import.meta.env.BASE_URL}data/areas.geojson`)
    .then((r) => r.json())
    .then((g) => Object.fromEntries(g.features.map((f: any) => [f.properties.code, [f.properties.cx, f.properties.cy]])));
  return centersCache;
}

/** ピン: 色 + 記号（◎/○/△/×）。色だけで区別しない */
function pinElement(code: string, data: AppData, now: number, onPick: (c: string) => void): HTMLDivElement {
  const m = AREA_BY_CODE[code];
  const p = pointNow(data.byCode.get(code), now);
  const l = p.state === 'ok' && p.lvl !== null ? LEVELS[p.lvl] : null;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'pin';
  el.style.setProperty('--pin-bg', l ? l.color : NEUTRAL.color);
  el.style.setProperty('--pin-ink', l ? l.ink : NEUTRAL.ink);
  // 読み上げは「明洞：混雑」。見える文字（略称・名前）は重なると隠すので、読み上げ用の文を別に持つ
  const tag = document.createElement('span');
  tag.className = 'pin-tag';
  tag.textContent = l ? l.short : '—';
  tag.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.className = 'pin-name';
  name.textContent = m.short;
  name.setAttribute('aria-hidden', 'true');
  const sr = document.createElement('span');
  sr.className = 'sr';
  sr.textContent = t('map.pinAria', { name: m.short, label: l ? l.label : t('state.stale') });
  el.append(tag, name, sr);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onPick(code);
  });
  // ボタンの外側の入れ物（重なった時の「+N」ボタンをピンのボタンの横に置くため）
  const wrap = document.createElement('div');
  wrap.className = 'pin-wrap';
  wrap.append(el);
  return wrap;
}

/**
 * 重なりの解消（クラスタリング）。優先順（定番順）に見て、
 * - ピン本体が先に出したピンと重なる → そのピンは隠し、先のピンに「+N」を付ける（押すとその範囲へ拡大）
 * - 名前だけが重なる → 名前だけ隠す（ピンの色と記号は出す）
 */
function declutter(list: Marker[], m: MlMap) {
  const shown: { mk: Marker; tag: DOMRect; members: Marker[] }[] = [];
  const names: DOMRect[] = [];
  const hit = (r: DOMRect, s: DOMRect, g: number) => r.left < s.right + g && r.right > s.left - g && r.top < s.bottom + g && r.bottom > s.top - g;
  for (const mk of list) {
    const el = mk.getElement();
    el.style.visibility = '';
    el.removeAttribute('aria-hidden');
    el.querySelector<HTMLElement>('.pin')!.tabIndex = 0;
    el.querySelector('.pin-more')?.remove();
    el.style.zIndex = '';
  }
  // 1 周目: ピン本体（記号の札）が重なるものをまとめる（札の下の三角の分も含めて 8px あける）
  for (const mk of list) {
    const el = mk.getElement();
    const tag = el.querySelector<HTMLElement>('.pin-tag')!.getBoundingClientRect();
    const owner = shown.find((s) => hit(tag, s.tag, 8));
    if (owner) {
      owner.members.push(mk);
      el.style.visibility = 'hidden';
      el.setAttribute('aria-hidden', 'true');
      el.querySelector<HTMLElement>('.pin')!.tabIndex = -1;
      continue;
    }
    shown.push({ mk, tag, members: [] });
  }
  // 2 周目: 名前は、地図の枠からはみ出さず、出ているどのピンの札にも、先に出した名前にも重ならない時だけ出す
  const box = m.getContainer().getBoundingClientRect();
  for (const s of shown) {
    const name = s.mk.getElement().querySelector<HTMLElement>('.pin-name')!;
    name.style.visibility = '';
    const nr = name.getBoundingClientRect();
    const out = nr.left < box.left || nr.right > box.right || nr.top < box.top || nr.bottom > box.bottom;
    if (out || names.some((x) => hit(nr, x, 2)) || shown.some((x) => x !== s && hit(nr, x.tag, 2))) name.style.visibility = 'hidden';
    else names.push(nr);
  }
  for (const s of shown) {
    if (!s.members.length) continue;
    const el = s.mk.getElement();
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'pin-more';
    more.innerHTML = `<span aria-hidden="true">+${s.members.length}</span><span class="sr">${t('map.cluster', { n: s.members.length })}</span>`;
    const zoomIn = (e: Event) => {
      e.stopPropagation();
      const b = new LngLatBounds();
      [s.mk, ...s.members].forEach((x) => b.extend(x.getLngLat()));
      m.fitBounds(b, { padding: 80, maxZoom: Math.max(m.getZoom() + 1.5, 14), duration: 400 });
    };
    more.addEventListener('click', zoomIn);
    el.append(more);
    // 「+N」が隣のピンの下に隠れないよう、まとめ役のピンを前に出す
    el.style.zIndex = '2';
  }
}

export function MapView({ data, now }: { data: AppData; now: number }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [centers, setCenters] = useState<Centers | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [region, setRegion] = useState<RegionId>(getRegion);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    loadCenters().then(setCenters).catch(() => setFailed(true));
  }, []);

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
    m.on('error', (e) => {
      if (!m.loaded() && (e as any)?.error?.status) setFailed(true);
    });
    m.on('load', () => {
      // 背景地図の文字は出さない（ピンの名前だけにする）
      for (const layer of m.getStyle().layers ?? []) if (layer.type === 'symbol') m.setLayoutProperty(layer.id, 'visibility', 'none');
      setReady(true);
    });
    // ピンを押した時は地図のクリック（選択解除）として扱わない
    m.on('click', (e) => {
      if ((e.originalEvent.target as HTMLElement | null)?.closest('.pin-wrap')) return;
      setSelected(null);
    });
    m.on('moveend', () => declutter(markers.current, m));
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // 選んだエリアの場所だけピンを立てて、その範囲に合わせる
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !centers) return;
    markers.current.forEach((x) => x.remove());
    // 重なった時は定番順で前の場所を出す
    const codes = sortPopular(
      region,
      AREAS.filter((a) => regionOf(a.code) === region && centers[a.code]).map((a) => a.code),
    );
    markers.current = codes.map((c) =>
      new Marker({ element: pinElement(c, data, now, setSelected), anchor: 'bottom' }).setLngLat(centers[c]).addTo(m),
    );
    declutter(markers.current, m);
  }, [ready, centers, region, data, Math.floor(now / 60000)]);

  // 初めの表示範囲: タブを選んだ時だけ、定番順の上位 TOP_N か所が入る範囲に合わせる（全体は縮小で見られる）
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !centers) return;
    const top = sortPopular(region, AREAS.filter((a) => regionOf(a.code) === region && centers[a.code]).map((a) => a.code)).slice(0, TOP_N);
    if (!top.length) return;
    const b = new LngLatBounds();
    top.forEach((c) => b.extend(centers[c]));
    // 余白: ピンの名前（最大 8 文字ほど、幅約 110px）がピンの左右に半分ずつはみ出すので左右 72px。
    // 上は凡例とピン本体の高さ、右は拡大縮小ボタンの分も見る
    m.fitBounds(b, { padding: { top: 88, bottom: 48, left: 72, right: 80 }, maxZoom: 14.5, duration: 0 });
  }, [ready, centers, region]);

  const sel = selected ? AREA_BY_CODE[selected] : null;

  return (
    <div class="page page-map">
      <Header />
      <div class="map-top">
        <div class="map-title">
          <h1 class="page-title">{t('map.title')}</h1>
          <span class="meta num">
            {data.observedAt && t('time.atPoint', { hm: fmtHM(data.observedAt) })}・{t('time.lastUpdatedShort', { hm: fmtHM(data.snap.updatedAt) })}
          </span>
        </div>
        <RegionTabs
          value={region}
          onChange={(v) => {
            setRegion(v);
            setRegionGlobal(v);
            setSelected(null);
          }}
        />
      </div>
      <div class="map-body">
        <div ref={el} class="map-canvas" />
        <ul class="map-legend" aria-label={t('map.legend')}>
          {LEVELS.map((l) => (
            <li key={l.lvl}>
              <i style={{ background: l.color, color: l.ink }}>{l.short}</i>
              {l.label}
            </li>
          ))}
        </ul>
        {failed && <div class="map-error">{t('map.loadFailed')}</div>}
        {sel && (
          <a class="map-sel" href={`#/a/${sel.code}`}>
            <span class="row-main">
              <span class="row-name">
                {sel.short}
                {sel.yomi && <small>{sel.yomi}</small>}
              </span>
              <span class="row-hint">{t('map.openDetail')}</span>
            </span>
            <LevelBadge p={pointNow(data.byCode.get(sel.code), now)} />
            <IconChevronRight />
          </a>
        )}
      </div>
    </div>
  );
}
