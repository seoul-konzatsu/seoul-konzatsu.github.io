import { useMemo, useState } from 'preact/hooks';
import { AREAS, type Category } from '../../shared/areas.ts';
import type { AppData } from '../app.tsx';
import { firstBusyAt, pointAt, summaryLine, type Offset } from '../lib/data.ts';
import { fmtHM, isNight, normalizeQuery } from '../lib/format.ts';
import { HOME_POPULAR_COUNT, POPULAR, POPULAR_RANK } from '../lib/popular.ts';
import { TimeTabs } from '../components/TimeTabs.tsx';
import { AreaRow } from '../components/AreaRow.tsx';
import { IconSearch } from '../components/Icons.tsx';
import { matchArea } from '../lib/search.ts';
import { t } from '../i18n/index.ts';

const CATS: Category[] = ['tour', 'street', 'heritage', 'park', 'station'];
type Sort = 'rank' | 'busyFirst';

export function HomeView({ data, offset, setOffset }: { data: AppData; offset: Offset; setOffset: (o: Offset) => void }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category>('tour');
  // 夜（21〜5時）は「明日早く混み始める順」を既定にする
  const [sort, setSort] = useState<Sort>(() => (isNight() ? 'busyFirst' : 'rank'));

  const nq = normalizeQuery(q);
  const results = useMemo(
    () => (nq ? AREAS.filter(matchArea(nq)).sort((a, b) => (POPULAR_RANK[a.code] ?? 999) - (POPULAR_RANK[b.code] ?? 999)) : []),
    [nq],
  );

  const top = POPULAR.slice(0, HOME_POPULAR_COUNT);
  const popular =
    sort === 'busyFirst'
      ? [...top].sort((a, b) => firstBusyAt(data.byCode.get(a)) - firstBusyAt(data.byCode.get(b)) || POPULAR_RANK[a] - POPULAR_RANK[b])
      : top;
  const others = AREAS.filter((m) => m.cat === cat && !top.includes(m.code));
  const summary = summaryLine(
    top.map((c) => pointAt(data.byCode.get(c), offset)),
    offset,
    data.observedAt,
  );

  return (
    <main class="home">
      <header class="top">
        <h1>{t('app.name')}</h1>
        <p class="top-src">{t('app.source')}</p>
      </header>

      <label class="search">
        <IconSearch size={20} />
        <input
          type="search"
          value={q}
          placeholder={t('search.placeholder')}
          aria-label={t('search.aria')}
          enterKeyHint="search"
          onInput={(e) => setQ((e.target as HTMLInputElement).value)}
        />
      </label>

      <TimeTabs value={offset} onChange={setOffset} />

      {nq ? (
        <section class="sec">
          <div class="sec-head">
            <h2>{t('search.results')}</h2>
            <span class="meta num">{t('search.count', { n: results.length })}</span>
          </div>
          {results.length ? (
            <ul class="rows">
              {results.map((m) => (
                <AreaRow key={m.code} code={m.code} area={data.byCode.get(m.code)} offset={offset} />
              ))}
            </ul>
          ) : (
            <p class="empty">{t('search.none', { q })}</p>
          )}
        </section>
      ) : (
        <>
          <p class="summary">
            {summary}
            <span class="asof num">
              {t('time.lastUpdated', { hm: fmtHM(data.snap.updatedAt) })}
            </span>
          </p>

          <section class="sec">
            <div class="sec-head">
              <h2>{t('home.popular')}</h2>
              <div class="textseg" role="group" aria-label={t('home.sort.aria')}>
                {(['rank', 'busyFirst'] as Sort[]).map((s) => (
                  <button key={s} class={sort === s ? 'on' : ''} aria-pressed={sort === s} onClick={() => setSort(s)}>
                    {t(`home.sort.${s}`)}
                  </button>
                ))}
              </div>
            </div>
            <ul class="rows">
              {popular.map((code) => (
                <AreaRow key={code} code={code} area={data.byCode.get(code)} offset={offset} />
              ))}
            </ul>
          </section>

          <section class="sec">
            <div class="sec-head">
              <h2>{t('home.others')}</h2>
              <span class="meta num">{t('home.othersCount', { n: AREAS.length })}</span>
            </div>
            <div class="utabs" role="group" aria-label={t('home.categoryAria')}>
              {CATS.map((c) => (
                <button key={c} class={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>
                  {t(`cat.${c}`)}
                </button>
              ))}
            </div>
            <ul class="rows">
              {others.map((m) => (
                <AreaRow key={m.code} code={m.code} area={data.byCode.get(m.code)} offset={offset} />
              ))}
            </ul>
          </section>
        </>
      )}

      <footer class="foot">
        {t('source.full')}
        <br />
        {t('source.terms')}
        <br />
        {t('source.popNote')}
        <br />
        {t('source.cycle')}
        <br />
        {t('app.copyright')}
      </footer>
    </main>
  );
}
