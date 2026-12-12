import type { Point } from '../lib/data.ts';
import { LEVELS, NEUTRAL } from '../lib/levels.ts';
import { t } from '../i18n/index.ts';

/** 混雑ラベル（色 + 文字）。データが無ければ白地に灰色の「データ更新待ち」 */
export function LevelBadge({ p, size = 'm' }: { p: Point; size?: 'm' | 'l' }) {
  const cls = size === 'l' ? 'badge badge-l' : 'badge';
  if (p.state !== 'ok' || p.lvl === null)
    return (
      <span class={`${cls} badge-none`} style={{ background: NEUTRAL.color, color: NEUTRAL.ink, borderColor: NEUTRAL.border }}>
        {t('state.stale')}
      </span>
    );
  const l = LEVELS[p.lvl];
  return (
    <span class={cls} style={{ background: l.color, color: l.ink, borderColor: l.color }}>
      {l.label}
    </span>
  );
}
