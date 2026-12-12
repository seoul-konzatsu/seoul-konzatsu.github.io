import type { HourCell } from '../lib/data.ts';
import { LEVELS } from '../lib/levels.ts';
import { fmtApprox, fmtWhen, kstHour } from '../lib/format.ts';
import { t } from '../i18n/index.ts';

/**
 * 12 時間（いまの時刻が属する時間から）。最初の列はいまの実測、その後は予報。
 * 棒の高さ（4 段）と色の両方で段階を表す（色だけに頼らない）。データの無い時間は空ける。
 * 画面読み上げ向けに同じ内容の表を持つ。
 */
export function ForecastChart({ cells, now }: { cells: HourCell[]; now: number }) {
  return (
    <>
      <div class="fc" aria-hidden="true">
        <div class="fc-bars">
          {cells.map((c) => {
            const l = c.lvl === null ? null : LEVELS[c.lvl];
            return (
              <div class={c.kind === 'now' ? 'fc-col now' : 'fc-col'} key={c.t}>
                {l && c.lvl !== null && (
                  <i style={{ height: `${(c.lvl + 1) * 25}%`, background: l.color, borderColor: c.lvl === 0 ? '#B9D6B1' : l.color }} />
                )}
              </div>
            );
          })}
        </div>
        <div class="fc-hours num">
          {cells.map((c, i) => (
            <span key={c.t}>{i === 0 ? t('time.now') : kstHour(c.t)}</span>
          ))}
        </div>
        <ul class="fc-legend">
          {LEVELS.map((l) => (
            <li key={l.lvl}>
              <i style={{ height: `${(l.lvl + 1) * 3}px`, background: l.color }} />
              {l.label}
            </li>
          ))}
        </ul>
      </div>
      <table class="sr">
        <caption>{t('detail.chartTable')}</caption>
        <tbody>
          {cells.map((c, i) => (
            <tr key={c.t}>
              <th scope="row">{i === 0 ? t('time.now') : fmtWhen(c.t, now)}</th>
              <td>{c.lvl === null ? t('detail.noData') : LEVELS[c.lvl].label}</td>
              <td>{c.lvl === null ? '' : fmtApprox(c.min, c.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
