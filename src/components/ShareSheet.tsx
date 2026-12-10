import { useEffect, useState } from 'preact/hooks';
import type { AreaNow } from '../../shared/types.ts';
import type { AreaMeta } from '../../shared/areas.ts';
import { downloadImage, renderShareCard, shareImage } from '../lib/share.ts';
import { levelInfo } from '../lib/levels.ts';
import { IconClose, IconDownload, IconLink, IconShare } from './Icons.tsx';
import { t } from '../i18n/index.ts';

export function ShareSheet({ area, meta, onClose }: { area: AreaNow; meta: AreaMeta; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const pageUrl = `${location.origin}/#/a/${area.code}`;
  const file = `konzatsu-${area.code}.png`;

  useEffect(() => {
    let u: string | null = null;
    renderShareCard(area, meta).then((b) => {
      setBlob(b);
      u = URL.createObjectURL(b);
      setUrl(u);
    });
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => {
      removeEventListener('keydown', esc);
      if (u) URL.revokeObjectURL(u);
    };
  }, [area, meta]);

  const text = t('share.text', { name: meta.short, label: levelInfo(area.lvl).label });

  async function share() {
    if (!blob) return;
    const r = await shareImage(blob, file, text, pageUrl);
    if (r === 'downloaded') setMsg(t('share.saved'));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setMsg(t('share.copied'));
    } catch {
      setMsg(t('share.copyFailed'));
    }
  }

  return (
    <div class="sheet-backdrop" onClick={onClose}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={t('share.title')} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <h2>{t('share.title')}</h2>
          <button class="icon-btn" onClick={onClose} aria-label={t('share.close')}>
            <IconClose />
          </button>
        </div>
        <div class="share-preview">{url ? <img src={url} alt={t('share.alt', { name: meta.short })} /> : <div class="spinner" />}</div>
        <button class="btn btn-primary" disabled={!blob} onClick={share}>
          <IconShare />
          {t('share.shareImage')}
        </button>
        <div class="share-row">
          <button class="btn btn-ghost" disabled={!blob} onClick={() => blob && (downloadImage(blob, file), setMsg(t('share.saved')))}>
            <IconDownload />
            {t('share.saveImage')}
          </button>
          <button class="btn btn-ghost" onClick={copy}>
            <IconLink />
            {t('share.copyLink')}
          </button>
        </div>
        {msg && <p class="sheet-note center">{msg}</p>}
      </div>
    </div>
  );
}
