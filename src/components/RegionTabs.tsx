import { REGIONS, type RegionId } from '../../shared/regions.ts';
import { t } from '../i18n/index.ts';

/** エリアタブ（ソウル市の 5 生活圏。表記は代表的な地名 2 つ） */
export function RegionTabs({ value, onChange }: { value: RegionId; onChange: (r: RegionId) => void }) {
  return (
    <div class="rtabs" role="tablist" aria-label={t('region.aria')}>
      {REGIONS.map((r) => (
        <button
          key={r.id}
          role="tab"
          aria-selected={value === r.id}
          class={value === r.id ? 'on' : ''}
          onClick={() => onChange(r.id)}
          onKeyDown={(e) => {
            const i = REGIONS.findIndex((x) => x.id === value);
            const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!d) return;
            const next = REGIONS[(i + d + REGIONS.length) % REGIONS.length];
            onChange(next.id);
            (e.currentTarget.parentElement?.children[REGIONS.indexOf(next)] as HTMLElement | undefined)?.focus();
          }}
          tabIndex={value === r.id ? 0 : -1}
        >
          {/* 「明洞・鍾路」を 2 行に（読み上げは「明洞・鍾路」のまま） */}
          <b>{r.ja.split('・')[0]}</b>
          <small>
            <span class="sr">・</span>
            {r.ja.split('・')[1]}
          </small>
        </button>
      ))}
    </div>
  );
}

/** 選んだエリアを画面間で共有（ホームと地図で同じタブ） */
let current: RegionId = 'center';
export const getRegion = () => current;
export const setRegionGlobal = (r: RegionId) => (current = r);
