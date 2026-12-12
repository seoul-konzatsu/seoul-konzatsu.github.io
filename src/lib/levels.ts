import type { Level } from '../../shared/types.ts';
import { t } from '../i18n/index.ts';

export interface LevelInfo {
  lvl: Level;
  /** 4 段階の表記 */
  label: string;
  /** 地図のピンに入れる短い表記（色だけで区別しないため） */
  short: string;
  /** 混雑ステータスカラー（混雑表示にだけ使う） */
  color: string;
  /** そのカラーの上に載せる文字色（コントラスト 4.5:1 以上） */
  ink: string;
}

// ink: #1F2933 は #DDEFD8 / #EFDFA8 / #E7B46A の上で 4.5:1 以上。
// #D86B63 の上では 3.6:1 に届かないため、ほぼ黒の #0B0F12（4.7:1）を使う。
const COLORS: [string, string][] = [
  ['#DDEFD8', '#1F2933'],
  ['#EFDFA8', '#1F2933'],
  ['#E7B46A', '#1F2933'],
  ['#D86B63', '#0B0F12'],
];

export const LEVELS: LevelInfo[] = COLORS.map(([color, ink], i) => ({
  lvl: i as Level,
  label: t(`level.${i as Level}`),
  short: t(`level.${i as Level}.short`),
  color,
  ink,
}));

export const levelInfo = (l: Level) => LEVELS[l];

/** データが無い・古い時のニュートラル表示（混雑色を使わない） */
export const NEUTRAL = { color: '#FFFFFF', ink: '#667085', border: '#D9DEE3' };
