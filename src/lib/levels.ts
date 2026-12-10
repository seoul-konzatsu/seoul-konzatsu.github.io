import type { Level } from '../../shared/types.ts';
import { t } from '../i18n/index.ts';

export interface LevelInfo {
  lvl: Level;
  /** 公式4段階の表記（グラフ・地図の凡例と同じ） */
  label: string;
  /** 状態ボックス用の文 */
  sentence: string;
  /** グラフ・地図の塗り（色覚多様性チェック済み） */
  color: string;
  /** 文字色・白文字背景用の濃い色（白地・白文字ともにコントラスト 4.5:1 以上） */
  badge: string;
  /** 淡い背景（状態表示にだけ使う） */
  tint: string;
}

const COLORS: [string, string, string][] = [
  ['#2E9E6E', '#1B7F58', '#E6F3EC'],
  ['#C9B740', '#6E7419', '#F3F1E0'],
  ['#E37529', '#B05A0C', '#FBEADD'],
  ['#B02A30', '#B02A30', '#F7E3E4'],
];

export const LEVELS: LevelInfo[] = COLORS.map(([color, badge, tint], i) => ({
  lvl: i as Level,
  label: t(`level.${i as Level}`),
  sentence: t(`level.${i as Level}.sentence`),
  color,
  badge,
  tint,
}));

export const levelInfo = (l: Level) => LEVELS[l];

/** データが無い・古い時のニュートラル表示 */
export const NEUTRAL = { color: '#B9BCB3', badge: '#5F6661', tint: '#EEEFEA' };
