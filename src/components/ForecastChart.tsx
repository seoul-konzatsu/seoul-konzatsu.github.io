import { useState } from 'preact/hooks';
import type { AreaNow } from '../../shared/types.ts';
import { timeline } from '../lib/data.ts';
import { LEVELS } from '../lib/levels.ts';
import { fmtApprox, fmtHour, fmtWhen, kstHour } from '../lib/format.ts';
import { t } from '../i18n/index.ts';

/**
 * いま + 最大12時間の予報。高さ = 推定人口（上限）、色 = 混雑段階。
 * 見込み文と同じ timeline() を使う。日付が変わる位置に「明日」の区切り線。
 */
export function ForecastChart({ area }: { area: AreaNow }) {
  const bars = timeline(area);
  const [sel, setSel] = useState<number | null>(null);
  if (bars.length <= 1) return <p class="muted">{t('state.noforecast')}</p>;

  const W = 340;
  const H = 156;
  const top = 18;
  const base = H - 22;
  const slot = W / bars.length;
  const bw = Math.max(8, Math.min(20, slot - 6));
  const maxPop = Math.max(1, ...bars.map((b) => b.max));
  const s = sel === null ? null : bars[sel];
  const label = (i: number) => (bars[i].now ? t('time.now') : fmtHour(bars[i].t));
  // 日付が変わる最初の棒
  const midnight = bars.findIndex((b, i) => i > 0 && kstHour(b.t) < kstHour(bars[i - 1].t));
  // 軸ラベル: 先頭の「いま」→ 日付が変わる棒 → 偶数番目の順に、隣と重ならないものだけ出す
  const shown = new Set<number>();
  for (const i of [0, midnight > 1 ? midnight : -1, ...bars.map((_, k) => (k % 2 === 0 ? k : -1))]) {
    if (i >= 0 && !shown.has(i - 1) && !shown.has(i + 1)) shown.add(i);
  }

  return (
    <div class="fc">
      <p class="fc-readout num" aria-live="polite">
        {s ? (
          <>
            <b>{s.now ? t('time.now') : t('time.around', { when: fmtWhen(s.t) })}</b>
            <span class="st" style={{ color: LEVELS[s.lvl].badge }}>
              <i style={{ background: LEVELS[s.lvl].color }} />
              {LEVELS[s.lvl].label}
            </span>
            <span>{fmtApprox(s.min, s.max)}</span>
          </>
        ) : (
          <span>{t('detail.chartHint')}</span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} class="fc-svg" role="img" aria-label={t('detail.chartAria')}>
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} class="fc-axis" />
        {midnight > 0 && (
          <g class="fc-day">
            <line x1={midnight * slot} x2={midnight * slot} y1={2} y2={base} />
            <text x={midnight * slot + 4} y={11}>
              {t('time.tomorrow')}
            </text>
          </g>
        )}
        {bars.map((b, i) => {
          const h = Math.max(4, (b.max / maxPop) * (base - top));
          const x = i * slot + (slot - bw) / 2;
          const r = Math.min(3, bw / 2);
          const d = `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + bw - r} Q${x + bw},${base - h} ${x + bw},${base - h + r} V${base} Z`;
          const dim = sel !== null && sel !== i;
          const showLabel = i === sel || (sel === null && shown.has(i));
          return (
            <g key={b.t}>
              <path d={d} fill={LEVELS[b.lvl].color} opacity={dim ? 0.4 : 1} />
              {showLabel && (
                <text x={x + bw / 2} y={H - 6} text-anchor="middle" class={i === sel ? 'fc-lbl on' : 'fc-lbl'}>
                  {label(i)}
                </text>
              )}
              <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" onClick={() => setSel(sel === i ? null : i)}>
                <title>{`${label(i)} ${LEVELS[b.lvl].label} ${fmtApprox(b.min, b.max)}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <ul class="fc-legend">
        {LEVELS.map((l) => (
          <li key={l.lvl}>
            <i style={{ background: l.color }} />
            {l.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
