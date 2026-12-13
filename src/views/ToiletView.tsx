import { useEffect, useMemo, useState } from 'preact/hooks';
import { AREAS, AREA_BY_CODE } from '../../shared/areas.ts';
import { REGION_BY_ID, regionOf, type RegionId } from '../../shared/regions.ts';
import { sortPopular } from '../../shared/popular.ts';
import { distanceM, isOpenAt, type Hours, type Toilet, type ToiletData } from '../../shared/toilets.ts';
import { Header } from '../components/Header.tsx';
import { RegionTabs, getRegion, setRegionGlobal } from '../components/RegionTabs.tsx';
import { IconExternal, IconPin } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

/** 一覧に出す数（近い順） */
const LIMIT = 30;

let dataCache: Promise<ToiletData> | null = null;
function loadToilets(): Promise<ToiletData> {
  dataCache ??= fetch(`${import.meta.env.BASE_URL}data/toilets.json`).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  });
  dataCache.catch(() => (dataCache = null));
  return dataCache;
}

type Centers = Record<string, { la: number; lo: number }>;
let centersCache: Promise<Centers> | null = null;
function loadCenters(): Promise<Centers> {
  centersCache ??= fetch(`${import.meta.env.BASE_URL}data/areas.geojson`)
    .then((r) => r.json())
    .then((g) => Object.fromEntries(g.features.map((f: any) => [f.properties.code, { la: f.properties.cy, lo: f.properties.cx }])));
  return centersCache;
}

/** ソウル時間の曜日（0=日）と 0 時からの分 */
function kstNow(now = Date.now()) {
  const d = new Date(now + 9 * 3600_000);
  return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
function fmtHours(h: Hours): string {
  if (h.t === 'all') return t('toilet.h24');
  if (h.t === 'unknown') return t('toilet.hUnknown');
  const close = h.c <= h.o ? `${t('time.nextDay')}${hm(h.c)}` : hm(h.c);
  return `${hm(h.o)}〜${close}${h.wd ? t('toilet.weekdays') : ''}`;
}

const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`);

/** 駅のトイレの場所: 「地下1階・2番出口付近」 */
function stPlace(st: NonNullable<Toilet['st']>): string {
  const parts: string[] = [];
  if (st.floor) parts.push(st.floor.startsWith('B') ? t('toilet.floorB', { n: st.floor.slice(1) }) : t('toilet.floor', { n: st.floor }));
  if (st.exit) parts.push(t('toilet.exit', { n: st.exit }));
  return parts.join('・');
}

/** NAVER Map の徒歩ルート（出発地は NAVER Map 側で現在地などを選ぶ。こちらの位置は URL に入れない） */
const naverWalkUrl = (x: Toilet) =>
  `https://map.naver.com/p/directions/-/${x.lo},${x.la},${encodeURIComponent(x.n)},,/-/walk`;

type Origin = { la: number; lo: number; label: string };
type Mode = { kind: 'idle' } | { kind: 'locating' } | { kind: 'here'; o: Origin } | { kind: 'area'; code: string; failed?: boolean };

/**
 * 近くのトイレ。現在地は端末の中だけで距離の計算に使い、送信も保存もしない（画面を離れたら消える）。
 * 位置情報が使えない時はエリア → 定番の場所からの距離で並べる。
 */
export function ToiletView() {
  const [data, setData] = useState<ToiletData | null>(null);
  const [err, setErr] = useState(false);
  const [centers, setCenters] = useState<Centers | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [region, setRegion] = useState<RegionId>(getRegion);
  const [openNow, setOpenNow] = useState(false);
  const [only24, setOnly24] = useState(false);

  useEffect(() => {
    loadToilets().then(setData, () => setErr(true));
    loadCenters().then(setCenters, () => {});
  }, []);

  const anchors = useMemo(() => sortPopular(region, AREAS.filter((a) => regionOf(a.code) === region).map((a) => a.code)).slice(0, 6), [region]);

  function locate() {
    if (!('geolocation' in navigator)) {
      setMode({ kind: 'area', code: anchors[0], failed: true });
      return;
    }
    setMode({ kind: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (p) => setMode({ kind: 'here', o: { la: p.coords.latitude, lo: p.coords.longitude, label: t('toilet.fromHere') } }),
      () => setMode({ kind: 'area', code: anchors[0], failed: true }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  function pickRegion(r: RegionId) {
    setRegion(r);
    setRegionGlobal(r);
    const first = sortPopular(r, AREAS.filter((a) => regionOf(a.code) === r).map((a) => a.code))[0];
    setMode((m) => ({ kind: 'area', code: first, failed: m.kind === 'area' ? m.failed : false }));
  }

  const origin: Origin | null =
    mode.kind === 'here' ? mode.o : mode.kind === 'area' && centers?.[mode.code] ? { ...centers[mode.code], label: t('toilet.fromPlace', { name: AREA_BY_CODE[mode.code].short }) } : null;

  const now = kstNow();
  const list = useMemo(() => {
    if (!data || !origin) return null;
    const all = data.items.map((x) => ({ x, d: distanceM(origin, x), open: isOpenAt(x.h, now) }));
    all.sort((a, b) => a.d - b.d);
    const pass = all.filter((r) => (!only24 || r.x.h.t === 'all') && (!openNow || r.open === true));
    // 「いま開いている」の時は、時間が読み取れないトイレを別に出す
    const unknown = openNow && !only24 ? all.filter((r) => r.open === null).slice(0, 10) : [];
    return { rows: pass.slice(0, LIMIT), unknown };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, origin?.la, origin?.lo, openNow, only24, now.min]);

  return (
    <div class="page">
      <Header />
      <main class="main toilet">
        <h1 class="page-title">{t('toilet.title')}</h1>

        {mode.kind !== 'here' && (
          <div class="toilet-start">
            <button class="btn btn-primary btn-wide" type="button" onClick={locate} disabled={mode.kind === 'locating'}>
              <IconPin />
              {mode.kind === 'locating' ? t('toilet.locating') : t('toilet.locate')}
            </button>
            <p class="meta">{t('toilet.privacy')}</p>
          </div>
        )}

        {mode.kind === 'area' && mode.failed && (
          <p class="toilet-msg" role="status">
            {t('toilet.locateFailed')}
          </p>
        )}

        {mode.kind !== 'here' && (
          <section class="sec" aria-labelledby="toilet-area">
            <h2 id="toilet-area" class="sec-title">
              {t('toilet.byArea')}
            </h2>
            <RegionTabs value={region} onChange={pickRegion} />
            <div class="chips" role="group" aria-label={t('toilet.anchorAria', { region: REGION_BY_ID[region].ja })}>
              {anchors.map((c) => (
                <button
                  key={c}
                  type="button"
                  class={mode.kind === 'area' && mode.code === c ? 'on' : ''}
                  aria-pressed={mode.kind === 'area' && mode.code === c}
                  onClick={() => setMode((m) => ({ kind: 'area', code: c, failed: m.kind === 'area' ? m.failed : false }))}
                >
                  {AREA_BY_CODE[c].short}
                </button>
              ))}
            </div>
          </section>
        )}

        {mode.kind === 'here' && (
          <p class="toilet-here">
            <IconPin />
            {t('toilet.hereNote')}
            <button class="btn btn-text" type="button" onClick={() => setMode({ kind: 'idle' })}>
              {t('toilet.byAreaShort')}
            </button>
          </p>
        )}

        {err && <p class="toilet-msg">{t('toilet.loadFailed')}</p>}

        {origin && (
          <section class="sec" aria-labelledby="toilet-list">
            <div class="toilet-head">
              <h2 id="toilet-list" class="sec-title">
                {origin.label}
              </h2>
              <div class="seg" role="group" aria-label={t('toilet.filter')}>
                <button type="button" class={openNow ? 'on' : ''} aria-pressed={openNow} onClick={() => setOpenNow(!openNow)}>
                  {t('toilet.openNow')}
                </button>
                <button type="button" class={only24 ? 'on' : ''} aria-pressed={only24} onClick={() => setOnly24(!only24)}>
                  {t('toilet.h24')}
                </button>
              </div>
            </div>
            {!list ? (
              !err && (
                <div class="status">
                  <div class="spinner" />
                </div>
              )
            ) : list.rows.length ? (
              <ul class="trows">
                {list.rows.map((r) => (
                  <ToiletRow key={`${r.x.n}${r.x.la}${r.x.lo}`} x={r.x} d={r.d} />
                ))}
              </ul>
            ) : (
              <p class="empty">{t('toilet.none')}</p>
            )}
            {list && list.unknown.length > 0 && (
              <>
                <h3 class="toilet-sub">{t('toilet.unknownTitle')}</h3>
                <ul class="trows">
                  {list.unknown.map((r) => (
                    <ToiletRow key={`${r.x.n}${r.x.la}${r.x.lo}`} x={r.x} d={r.d} />
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        <p class="meta toilet-note">{t('toilet.note')}</p>
        {data && <p class="meta">{t('toilet.updated', { d: new Date(data.updatedAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }) })}</p>}
      </main>
    </div>
  );
}

/**
 * 公式の日本語の駅名に「駅」を付ける（公式表記そのものは変えない）。漢字表記があれば前に置く。
 * 「ソウル駅」のように既に付いていればそのまま、括弧書きがあればその前に付ける（ワンシムニ駅(ソンドン区庁)）。
 */
function jaStation(ja: string, kj?: string): string {
  if (/駅/.test(ja)) return ja;
  const i = ja.search(/[(（]/);
  const kana = i < 0 ? ja : ja.slice(0, i).trimEnd();
  const sub = i < 0 ? '' : ja.slice(i);
  // 漢字があれば「乙支路入口（ウルチロイック）駅」、無ければカタカナだけ
  return kj ? `${kj}（${kana}）駅${sub}` : `${kana}駅${sub}`;
}

function ToiletRow({ x, d }: { x: Toilet; d: number }) {
  const badges: string[] = [];
  if (x.st?.gate === 'in') badges.push(t('toilet.gateIn'));
  else if (x.st?.gate === 'out') badges.push(t('toilet.gateOut'));
  else if (x.st) badges.push(t('toilet.station'));
  if (x.h.t === 'all') badges.push(t('toilet.h24'));
  // 種類が無い民間開放は、大きいラベルを「民間開放トイレ」にするのでバッジは重ねない
  const kindLabel = x.k ? t(`toilet.kind.${x.k}`) : t(x.pv ? 'toilet.kind.private' : 'toilet.kind.none');
  if (x.pv && x.k) badges.push(t('toilet.private'));
  if (x.acc) badges.push(t('toilet.acc'));
  const place = x.st ? stPlace(x.st) : '';
  return (
    <li class="trow">
      <div class="trow-top">
        <span class="trow-name">
          {/* 大きく日本語（場所の種類）、小さく韓国語の名前（現地の看板・NAVER Map と照らし合わせる用） */}
          {x.st && !x.st.ja ? (
            // 公式の日本語表記が無い駅は韓国語のまま（推測で訳さない）
            <span class="trow-ja" lang="ko">
              {x.n}
            </span>
          ) : (
            <span class="trow-ja">{x.st?.ja ? jaStation(x.st.ja, x.st.kj) : kindLabel}</span>
          )}
          {(!x.st || x.st.ja) && (
            <span class="trow-ko" lang="ko">
              {x.n}
            </span>
          )}
        </span>
        <span class="trow-dist num">{fmtDist(d)}</span>
      </div>
      <p class="trow-sub">
        {/* 24時間はバッジで示すので、ここでは重ねて書かない */}
        {x.h.t !== 'all' && <span class="num">{fmtHours(x.h)}</span>}
        {x.st && <span>{x.st.line.replace('호선', t('toilet.line'))}</span>}
        {place && <span>{place}</span>}
      </p>
      {badges.length > 0 && (
        <p class="trow-badges">
          {badges.map((b) => (
            <span key={b} class="tbadge">
              {b}
            </span>
          ))}
        </p>
      )}
      <a class="trow-link" href={naverWalkUrl(x)} target="_blank" rel="noopener noreferrer">
        <IconExternal />
        {t('detail.naver')}
        <span class="sr">（{t('detail.external')}）</span>
      </a>
    </li>
  );
}
