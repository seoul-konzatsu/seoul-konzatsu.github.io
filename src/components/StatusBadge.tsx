import type { Point } from '../lib/data.ts';
import { levelInfo, NEUTRAL } from '../lib/levels.ts';
import { t } from '../i18n/index.ts';

const ok = (p: Point) => p.state === 'ok' && p.lvl !== null;

export function statusText(p: Point, mode: 'label' | 'sentence' = 'label'): string {
  if (p.state === 'stale') return t('state.stale');
  if (!ok(p)) return t('state.noforecast');
  return mode === 'label' ? levelInfo(p.lvl!).label : levelInfo(p.lvl!).sentence;
}

/** 文字色（白地で 4.5:1 以上） */
export const statusInk = (p: Point) => (ok(p) ? levelInfo(p.lvl!).badge : NEUTRAL.badge);
/** 塗り（グラフ・地図と同じ色） */
export const statusFill = (p: Point) => (ok(p) ? levelInfo(p.lvl!).color : NEUTRAL.color);
export const statusTint = (p: Point) => (ok(p) ? levelInfo(p.lvl!).tint : NEUTRAL.tint);

/** 色だけに頼らない状態表示: 色の四角 + 段階名 */
export function StatusLabel({ p, mode = 'label', class: cls = '' }: { p: Point; mode?: 'label' | 'sentence'; class?: string }) {
  return (
    <span class={`st ${cls}`} style={{ color: statusInk(p) }}>
      <i style={{ background: statusFill(p) }} aria-hidden="true" />
      {statusText(p, mode)}
    </span>
  );
}
