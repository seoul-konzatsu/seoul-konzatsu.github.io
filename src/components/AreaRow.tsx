import type { AreaNow } from '../../shared/types.ts';
import { AREA_BY_CODE } from '../../shared/areas.ts';
import { outlook, pointAt, type Offset } from '../lib/data.ts';
import { StatusLabel, statusFill } from './StatusBadge.tsx';
import { IconChevronRight } from './Icons.tsx';

/** 一覧の 1 行: 状態色の縦線 / 地名・読み / 見込み / 段階名 */
export function AreaRow({ code, area, offset }: { code: string; area?: AreaNow; offset: Offset }) {
  const m = AREA_BY_CODE[code];
  if (!m) return null;
  const p = pointAt(area, offset);
  return (
    <li>
      <a href={`#/a/${code}`} class="row">
        <i class="row-bar" style={{ background: statusFill(p) }} aria-hidden="true" />
        <span class="row-main">
          <span class="row-name">
            <b>{m.short}</b>
            {m.yomi && <small>{m.yomi}</small>}
          </span>
          <span class="row-hint">{outlook(area, p)}</span>
        </span>
        <StatusLabel p={p} class="row-st" />
        <span class="row-chev" aria-hidden="true">
          <IconChevronRight size={16} />
        </span>
      </a>
    </li>
  );
}
