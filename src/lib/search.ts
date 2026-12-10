import type { AreaMeta } from '../../shared/areas.ts';
import { normalizeQuery } from './format.ts';

/** 日本語名・表示名・韓国語名・カタカナ・ひらがな読みのどれでも当たる */
export const matchArea = (nq: string) => (m: AreaMeta) =>
  [m.ja, m.short, m.ko, m.yomi, m.kana].some((s) => normalizeQuery(s).includes(nq));
