import { useEffect, useState } from 'preact/hooks';
import type { AreaMeta } from '../../shared/areas.ts';
import { IconClose } from './Icons.tsx';
import { t } from '../i18n/index.ts';

let centers: Promise<Record<string, [number, number]>> | null = null;
function loadCenters() {
  centers ??= fetch(`${import.meta.env.BASE_URL}data/areas.geojson`)
    .then((r) => r.json())
    .then((g) => Object.fromEntries(g.features.map((f: any) => [f.properties.code, [f.properties.cx, f.properties.cy]])));
  return centers;
}

/** 外部の地図アプリで開く（Google マップ / NAVER Map） */
export function OpenMapSheet({ meta, onClose }: { meta: AreaMeta; onClose: () => void }) {
  const [c, setC] = useState<[number, number] | null>(null);
  useEffect(() => {
    loadCenters().then((m) => setC(m[meta.code] ?? null)).catch(() => {});
  }, [meta.code]);

  const q = encodeURIComponent(meta.ko);
  const google = c
    ? `https://www.google.com/maps/search/?api=1&query=${c[1]},${c[0]}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
  const naver = `https://map.naver.com/p/search/${q}`;

  return (
    <div class="sheet-backdrop" onClick={onClose}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={t('openmap.title')} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <h2>{t('openmap.title')}</h2>
          <button class="icon-btn" onClick={onClose} aria-label={t('share.close')}>
            <IconClose />
          </button>
        </div>
        <a class="btn btn-primary" href={naver} target="_blank" rel="noopener noreferrer">
          {t('openmap.naver')}
        </a>
        <a class="btn btn-ghost" href={google} target="_blank" rel="noopener noreferrer">
          {t('openmap.google')}
        </a>
        <p class="sheet-note">{t('openmap.note')}</p>
      </div>
    </div>
  );
}
