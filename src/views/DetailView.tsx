import { AREA_BY_CODE } from '../../shared/areas.ts';
import { AREA_PHOTOS } from '../../shared/area-extra.ts';
import { REGION_BY_ID, regionOf } from '../../shared/regions.ts';
import type { AppData } from '../app.tsx';
import { calmRanges, forecastWindow, hourCells, hourSpan, pointNow } from '../lib/data.ts';
import { fmtApprox, fmtCalm, fmtHM, fmtSpan } from '../lib/format.ts';
import { toggleSaved, useSaved } from '../lib/saved.ts';
import { naverSearchUrl, useCopy } from '../lib/device.ts';
import { Header } from '../components/Header.tsx';
import { LevelBadge } from '../components/Level.tsx';
import { ForecastChart } from '../components/ForecastChart.tsx';
import { Footer } from '../components/Footer.tsx';
import { IconCar, IconCopy, IconExternal, IconHeart, IconShare } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

export function NotFound({ msg }: { msg: string }) {
  return (
    <div class="page">
      <Header />
      <main class="main">
        <div class="status">
          <p>{msg}</p>
          <a class="btn btn-ghost" href="#/">
            {t('detail.toHome')}
          </a>
        </div>
      </main>
    </div>
  );
}

export function DetailView({ code, data, now }: { code: string; data: AppData; now: number }) {
  const meta = AREA_BY_CODE[code];
  const area = data.byCode.get(code);
  const saved = useSaved().includes(code);
  const [copyMsg, copy] = useCopy();
  if (!meta) return <NotFound msg={t('detail.notFound')} />;

  const p = pointNow(area, now);
  const bars = forecastWindow(area, now);
  const calm = calmRanges(area, bars, now);
  const cells = hourCells(area, now);
  const [s0, s1] = hourSpan(now);
  const region = regionOf(code);
  const r = region ? REGION_BY_ID[region] : null;
  const photo = AREA_PHOTOS[code];

  return (
    <div class="page">
      <Header />
      <main class="main">
        {/* 写真は任意。shared/area-extra.ts の AREA_PHOTOS に入れた場所だけ表示する */}
        {photo && (
          <figure class="photo">
            <img src={photo.src} alt={photo.alt} width={343} height={180} loading="lazy" />
            <figcaption>{photo.credit}</figcaption>
          </figure>
        )}

        <section class="d-head">
          <div class="d-title">
            <h1>
              {meta.short}
              {meta.yomi && <small>{meta.yomi}</small>}
            </h1>
            {r && <p class="meta">{t('region.area', { ja: r.ja, zone: r.zone })}</p>}
          </div>
          <button
            class={saved ? 'icon-btn heart on' : 'icon-btn heart'}
            onClick={() => toggleSaved(code)}
            aria-pressed={saved}
            aria-label={saved ? t('detail.unsave') : t('detail.save')}
          >
            <IconHeart filled={saved} />
          </button>
        </section>

        <section class="d-now card">
          <div class="d-now-row">
            <LevelBadge p={p} size="l" />
            {p.state === 'ok' && (
              <span class="d-pop">
                <span class="meta">{t('pop.label')}</span>
                <b class="num">{fmtApprox(p.min, p.max)}</b>
              </span>
            )}
          </div>
          <p class="d-obs num">{area ? t('time.atPointNow', { hm: fmtHM(area.t) }) : t('state.stale')}</p>
          <p class="meta num">{t('time.lastUpdatedShort', { hm: fmtHM(data.snap.updatedAt) })}</p>
          {p.delayed && area && <p class="notice">{t('state.delayed', { hm: fmtHM(area.at) })}</p>}
        </section>
        {area && (
          <a class="btn btn-ghost btn-s" href={`#/share/${code}`}>
            <IconShare />
            {t('detail.share')}
          </a>
        )}

        {cells.some((c) => c.kind === 'fc') && (
          <section class="sec">
            <div class="sec-head">
              <h2>{t('detail.forecast')}</h2>
              <span class="meta num nw">{t('home.span', { span: fmtSpan(s0, s1, now) })}</span>
            </div>
            <ForecastChart cells={cells} now={now} />
            <div class="calm">
              <span class="meta">{t('detail.calm')}</span>
              <p class="num">{calm.length ? calm.map((c, i) => <span key={i} class="nw">{i ? '、' : ''}{fmtCalm(c, now)}</span>) : t('home.noCalm')}</p>
            </div>
          </section>
        )}

        <section class="sec ko">
          <span class="meta">{t('detail.koName')}</span>
          <p class="ko-name" lang="ko">
            {meta.ko}
          </p>
          <div class="btn-col">
            <button class="btn btn-ghost" onClick={() => copy(meta.ko, t('detail.copied'), t('detail.copyFailed'))}>
              <IconCopy />
              {t('detail.copyKo')}
            </button>
            <a class="btn btn-ghost" href={naverSearchUrl(meta.ko)} target="_blank" rel="noopener noreferrer">
              <IconExternal />
              {t('detail.naver')}
              <span class="sr">（{t('detail.external')}）</span>
            </a>
          </div>
          <p class="toast" role="status" aria-live="polite">
            {copyMsg ?? ''}
          </p>
          <div class="near">
            <a class="btn btn-ghost btn-wide" href="#/my/naver">
              <IconCar />
              {t('detail.nearGo')}
            </a>
            <p class="meta">{t('detail.nearNote')}</p>
          </div>
        </section>

        <Footer>
          <p>
            <a class="foot-link" href="https://kankoku-wasuremono.github.io/" target="_blank" rel="noopener">
              {t('detail.lostItem')}
            </a>
          </p>
          {meta.short !== meta.ja && <p>{t('detail.official', { ja: meta.ja })}</p>}
        </Footer>
      </main>

    </div>
  );
}
