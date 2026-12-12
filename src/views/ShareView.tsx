import { useEffect, useState } from 'preact/hooks';
import { AREAS, AREA_BY_CODE } from '../../shared/areas.ts';
import { REGION_BY_ID, regionOf } from '../../shared/regions.ts';
import { sortPopular } from '../../shared/popular.ts';
import type { AppData } from '../app.tsx';
import { pointNow } from '../lib/data.ts';
import { canShareImage, renderShareCard, shareOrSave } from '../lib/share.ts';
import { Header } from '../components/Header.tsx';
import { NotFound } from './DetailView.tsx';
import { IconImage, IconShare } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

/** 同じエリアタブで、いま「ゆったり」の場所（定番順で最初の 1 か所。遅れているデータは使わない） */
export function nearCalmOf(code: string, data: AppData, now: number): string | undefined {
  const region = regionOf(code);
  if (!region) return undefined;
  const codes = sortPopular(region, AREAS.filter((a) => regionOf(a.code) === region && a.code !== code).map((a) => a.code));
  const hit = codes.find((c) => {
    const p = pointNow(data.byCode.get(c), now);
    return p.state === 'ok' && !p.delayed && p.lvl === 0;
  });
  return hit ? AREA_BY_CODE[hit].short : undefined;
}

export function ShareView({ code, data, now }: { code: string; data: AppData; now: number }) {
  const meta = AREA_BY_CODE[code];
  const area = data.byCode.get(code);
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = pointNow(area, now);
  const region = regionOf(code);
  const regionLabel = region ? t('region.area', { ja: REGION_BY_ID[region].ja }) : '';
  const ok = !!meta && !!area && p.state === 'ok';
  const minute = Math.floor(now / 60_000);

  // 保存・共有される画像そのものをプレビューに出す
  useEffect(() => {
    if (!ok) return;
    let url = '';
    let alive = true;
    renderShareCard({ area: area!, meta, regionLabel, nearCalm: nearCalmOf(code, data, now), now })
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setImg({ blob, url });
      })
      .catch(() => alive && setMsg(t('share.failed')));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [code, data, minute, ok]);

  if (!meta || !area) return <NotFound msg={t('detail.notFound')} />;
  const canShare = canShareImage();

  async function go() {
    if (!img) return;
    setBusy(true);
    setMsg(null);
    const link = `${location.origin}${import.meta.env.BASE_URL}#/a/${code}`;
    const r = await shareOrSave(img.blob, `seoul-konzatsu-${code}.png`, link, `${meta.short}｜${t('app.name')}`);
    setMsg(r === 'saved' ? t('share.saved') : null);
    setBusy(false);
  }

  return (
    <div class="page">
      <Header />
      <main class="main">
        <h1 class="page-title">{t('share.title')}</h1>
        {ok ? (
          <div class="scard-img">{img ? <img src={img.url} width={1080} height={1350} alt={t('share.alt', { name: meta.short })} /> : <div class="spinner" />}</div>
        ) : (
          <p class="notice">{t('state.stale')}</p>
        )}
        <button class="btn btn-primary btn-s" onClick={go} disabled={busy || !img}>
          {canShare ? <IconShare /> : <IconImage />}
          {canShare ? t('share.share') : t('share.save')}
        </button>
        <p class="toast" role="status" aria-live="polite">
          {msg ?? ''}
        </p>
        <p class="meta">{t('share.note')}</p>
      </main>
    </div>
  );
}
