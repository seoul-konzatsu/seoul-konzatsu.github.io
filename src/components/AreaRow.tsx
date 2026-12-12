import type { AreaNow } from '../../shared/types.ts';
import { AREA_BY_CODE } from '../../shared/areas.ts';
import { hourCells, hourSpan, pointNow } from '../lib/data.ts';
import { fmtApprox, fmtSpanEnd } from '../lib/format.ts';
import { LEVELS } from '../lib/levels.ts';
import { LevelBadge } from './Level.tsx';
import { t } from '../i18n/index.ts';

/** 一覧の 1 行: 名前・いまの混雑・推定人数・12 時間の色の帯 */
export function AreaRow({ code, area, now }: { code: string; area: AreaNow | undefined; now: number }) {
  const m = AREA_BY_CODE[code];
  const p = pointNow(area, now);
  const [s0, s1] = hourSpan(now);
  const span0 = fmtSpanEnd(s0, now);
  const span1 = fmtSpanEnd(s1, now);
  return (
    <li>
      <a class="hrow" href={`#/a/${code}`}>
        <span class="hrow-main">
          <span class="hrow-top">
            <span class="hrow-name">{m.short}</span>
            <LevelBadge p={p} />
          </span>
          <span class="hrow-pop num">
            {p.state !== 'ok' ? '' : p.delayed ? t('row.delayed') : `${t('pop.label')} ${fmtApprox(p.min, p.max)}`}
          </span>
        </span>
        <span class="hrow-band">
          <span class="band-hours num" aria-hidden="true">
            <span>{span0}</span>
            <span>{span1}</span>
          </span>
          <Band area={area} now={now} />
        </span>
      </a>
    </li>
  );
}

/**
 * 12 時間の混雑の帯（1 マス = 1 時間。詳細のグラフと同じく、いまの時刻が属する時間から）。
 * 左端はいまの実測で、枠線で示す。データの無い時間は空白のマス（推測で埋めない）。
 */
export function Band({ area, now }: { area: AreaNow | undefined; now: number }) {
  return (
    <span class="band" aria-hidden="true">
      {hourCells(area, now).map((c, i) => (
        <i
          key={c.t}
          class={i === 0 ? 'now' : undefined}
          style={c.lvl === null ? undefined : { background: LEVELS[c.lvl].color, borderColor: c.lvl === 0 ? '#B9D6B1' : LEVELS[c.lvl].color }}
        />
      ))}
    </span>
  );
}
