import { useState } from 'preact/hooks';
import { AREAS } from '../../shared/areas.ts';
import { REGIONS, REGION_BY_ID, regionOf, type RegionId } from '../../shared/regions.ts';
import { AREA_BY_CODE } from '../../shared/areas.ts';
import { hotelOf, usePlaces } from '../lib/places.ts';
import { popularAll, sortPopular } from '../../shared/popular.ts';
import type { AppData } from '../app.tsx';
import { pointNow } from '../lib/data.ts';
import { fmtHM } from '../lib/format.ts';
import { Header } from '../components/Header.tsx';
import { RegionTabs, getRegion, setRegionGlobal } from '../components/RegionTabs.tsx';
import { AreaRow } from '../components/AreaRow.tsx';
import { Footer } from '../components/Footer.tsx';
import { IconSearch, IconClose, IconPeople, IconHangul, IconBed } from '../components/Icons.tsx';
import { searchAreas } from '../lib/search.ts';
import { t } from '../i18n/index.ts';

/** 空いている順: いまの段階が低い順 → 推定人数が少ない順。データなしは最後 */
export function sortCalm(codes: string[], data: AppData, now: number): string[] {
  const key = (c: string) => {
    const p = pointNow(data.byCode.get(c), now);
    return p.state === 'ok' && p.lvl !== null ? [p.lvl, p.max] : [9, 0];
  };
  return [...codes].sort((a, b) => {
    const [la, ma] = key(a);
    const [lb, mb] = key(b);
    return la - lb || ma - mb || a.localeCompare(b);
  });
}

/** いま行きやすい定番スポット: 全エリアの定番順で、いま「ゆったり」→「ふつう」の順に最大 5 か所（遅れているデータは使わない） */
export function easyPicks(data: AppData, now: number, n = 5): string[] {
  const order = popularAll(REGIONS.map((r) => r.id));
  const at = (lvl: number) =>
    order.filter((c) => {
      const p = pointNow(data.byCode.get(c), now);
      return p.state === 'ok' && !p.delayed && p.lvl === lvl;
    });
  return [...at(0), ...at(1)].slice(0, n);
}

type Sort = 'popular' | 'calm';
/** 並び順・検索語は画面を移っても保つ（端末には保存しない） */
let sortMode: Sort = 'popular';
let lastQuery = '';

export function HomeView({ data, now }: { data: AppData; now: number }) {
  const [region, setRegion] = useState<RegionId>(getRegion);
  const [sort, setSort] = useState<Sort>(sortMode);
  const [q, setQ] = useState(lastQuery);
  const hits = q.trim() ? searchAreas(q) : null;
  const r = REGION_BY_ID[region];
  const inRegion = AREAS.filter((a) => regionOf(a.code) === region).map((a) => a.code);
  const codes = sort === 'popular' ? sortPopular(region, inRegion) : sortCalm(inRegion, data, now);
  const hotel = hotelOf(usePlaces());
  const picks = easyPicks(data, now);
  const obs = data.observedAt ? t('time.atPointNow', { hm: fmtHM(data.observedAt) }) : t('state.stale');
  const toList = () => document.getElementById('home-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const pick = (s: Sort) => {
    sortMode = s;
    setSort(s);
  };

  return (
    <div class="page">
      <Header />
      <main class="main dense">
        <p class="intro">{t('home.intro')}</p>
        <form class="search" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
          <IconSearch />
          <input
            type="search"
            value={q}
            onInput={(e) => setQ((lastQuery = e.currentTarget.value))}
            placeholder={t('search.placeholder')}
            aria-label={t('search.label')}
            enterKeyHint="search"
            autoComplete="off"
          />
          {q && (
            <button type="button" class="search-clear" onClick={() => setQ((lastQuery = ''))} aria-label={t('search.clear')}>
              <IconClose size={18} />
            </button>
          )}
        </form>


        {hits ? (
          <section class="sec" aria-labelledby="search-res">
            <h2 id="search-res" class="list-title" aria-live="polite">
              {hits.length ? t('search.count', { n: hits.length }) : t('search.none')}
            </h2>
            {hits.length > 0 && (
              <ul class="hrows">
                {hits.map((a) => (
                  <AreaRow key={a.code} code={a.code} area={data.byCode.get(a.code)} now={now} />
                ))}
              </ul>
            )}
          </section>
        ) : (
          <>
        <nav class="actions" aria-label={t('home.actions')}>
          <button type="button" onClick={toList}>
            <IconPeople />
            {t('home.act.crowd')}
          </button>
          <a href="#/my/naver">
            <IconHangul />
            {t('home.act.address')}
          </a>
          <a href={hotel ? `#/taxi/p/${hotel.id}` : '#/my/naver?hotel=1'}>
            <IconBed />
            {t('home.act.hotel')}
          </a>
        </nav>

        {picks.length > 0 && (
          <section class="picks" aria-labelledby="picks-title">
            <div class="picks-head">
              <h2 id="picks-title">{t('home.picks')}</h2>
              <span class="meta num">{obs}</span>
            </div>
            <ol>
              {picks.map((c) => (
                <li key={c}>
                  <a href={`#/a/${c}`}>{AREA_BY_CODE[c].short}</a>
                </li>
              ))}
            </ol>
          </section>
        )}

        <RegionTabs
          value={region}
          onChange={(v) => {
            setRegion(v);
            setRegionGlobal(v);
          }}
        />

        <section class="sec" aria-labelledby="home-list">
          <div class="list-head">
            <h2 id="home-list">
              {t('region.area', { ja: r.ja })}
              <span class="sr">{t('home.statusSr')}</span>
            </h2>
            <div class="seg" role="group" aria-label={t('home.sortAria')}>
              <button aria-pressed={sort === 'popular'} onClick={() => pick('popular')}>
                {t('home.sortPopular')}
              </button>
              <button aria-pressed={sort === 'calm'} onClick={() => pick('calm')}>
                {t('home.sortCalm')}
              </button>
            </div>
          </div>
          {/* データの時刻は定番スポットの見出しにある。無い時だけここに出す */}
          {picks.length === 0 && <p class="band-note meta num">{obs}</p>}
          <ul class="hrows">
            {codes.map((c) => (
              <AreaRow key={c} code={c} area={data.byCode.get(c)} now={now} />
            ))}
          </ul>
        </section>
          </>
        )}
        <Footer />
      </main>
    </div>
  );
}
