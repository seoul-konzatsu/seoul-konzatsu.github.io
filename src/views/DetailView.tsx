import { useState } from 'preact/hooks';
import { AREA_BY_CODE } from '../../shared/areas.ts';
import type { AppData } from '../app.tsx';
import { navDepth } from '../app.tsx';
import { outlook, pointAt } from '../lib/data.ts';
import { fmtApprox, fmtHM } from '../lib/format.ts';
import { toggleSaved, useSaved } from '../lib/saved.ts';
import { StatusLabel, statusFill, statusTint } from '../components/StatusBadge.tsx';
import { ForecastChart } from '../components/ForecastChart.tsx';
import { VoteBox } from '../components/VoteBox.tsx';
import { ShareSheet } from '../components/ShareSheet.tsx';
import { OpenMapSheet } from '../components/OpenMapSheet.tsx';
import { IconBookmark, IconChevronLeft, IconPin, IconShare } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

function back() {
  if (navDepth > 0) history.back();
  else location.hash = '#/';
}

export function DetailView({ code, data }: { code: string; data: AppData }) {
  const meta = AREA_BY_CODE[code];
  const area = data.byCode.get(code);
  const saved = useSaved().includes(code);
  const [sheet, setSheet] = useState<'share' | 'map' | null>(null);
  const [copyMsg, setCopyMsg] = useState<string | null>(null);

  if (!meta)
    return (
      <main class="detail">
        <div class="status">
          <p>{t('detail.notFound')}</p>
          <a class="btn btn-ghost" href="#/">
            {t('detail.toHome')}
          </a>
        </div>
      </main>
    );

  // 詳細は常に「いま」の実測を基準にする（グラフの1本目と同じ値）
  const p = pointAt(area, 0);

  async function copyKo() {
    try {
      await navigator.clipboard.writeText(meta.koShort);
      setCopyMsg(t('detail.copied'));
    } catch {
      setCopyMsg(t('detail.copyFailed'));
    }
    setTimeout(() => setCopyMsg(null), 2500);
  }

  return (
    <main class="detail">
      <header class="d-head">
        <button class="icon-btn" onClick={back} aria-label={t('detail.back')}>
          <IconChevronLeft />
        </button>
        <h1>
          {meta.short}
          {meta.yomi && <span class="d-yomi">{meta.yomi}</span>}
        </h1>
        <button
          class={saved ? 'icon-btn d-save on' : 'icon-btn d-save'}
          onClick={() => toggleSaved(code)}
          aria-pressed={saved}
          aria-label={saved ? t('detail.unsave') : t('detail.save')}
        >
          <IconBookmark filled={saved} />
        </button>
      </header>

      <section class="d-status" style={{ background: statusTint(p), borderLeftColor: statusFill(p) }}>
        <StatusLabel p={p} mode="sentence" class="d-st" />
        <p class="d-outlook">{outlook(area, p)}</p>
        <p class="d-asof num">
          {area ? t('time.obsAndUpdated', { obs: fmtHM(area.t), upd: fmtHM(data.snap.updatedAt) }) : t('state.stale')}
        </p>
      </section>

      {area && (
        <section class="block">
          <div class="block-head">
            <h2>{t('detail.forecast')}</h2>
            <span class="meta">{t('detail.forecastSpan')}</span>
          </div>
          <ForecastChart area={area} />
        </section>
      )}

      <section class="block d-pop">
        <span class="d-pop-label">{t('detail.population')}</span>
        <span class="d-pop-val num">{p.state === 'ok' ? fmtApprox(p.min, p.max) : '—'}</span>
      </section>

      <div class="d-actions">
        <button class="btn btn-primary" onClick={() => setSheet('map')}>
          <IconPin size={20} filled />
          {t('detail.openMap')}
        </button>
        <button class="btn btn-ghost" onClick={() => setSheet('share')} disabled={!area}>
          <IconShare size={20} />
          {t('detail.share')}
        </button>
      </div>

      <section class="block d-ko">
        <div class="d-ko-main">
          <span class="meta">{t('detail.koName')}</span>
          <b lang="ko">{meta.koShort}</b>
          <small>{copyMsg ?? t('detail.koNameNote')}</small>
        </div>
        <button class="btn btn-ghost btn-sm" onClick={copyKo}>
          {t('detail.copyKo')}
        </button>
      </section>

      <VoteBox code={code} name={meta.short} />

      <footer class="foot">
        <a class="foot-link" href="https://kankoku-wasuremono.github.io/" target="_blank" rel="noopener">
          {t('detail.lostItem')}
        </a>
        <br />
        {meta.short !== meta.ja && (
          <>
            {t('detail.official', { ja: meta.ja })}
            <br />
          </>
        )}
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

      {sheet === 'share' && area && <ShareSheet area={area} meta={meta} onClose={() => setSheet(null)} />}
      {sheet === 'map' && <OpenMapSheet meta={meta} onClose={() => setSheet(null)} />}
    </main>
  );
}
