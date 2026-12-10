// UI 文言はすべて ja.json に集約する（地名データは shared/areas.ts）
import ja from './ja.json';

export type MsgKey = keyof typeof ja;

/** t('report.count', { n: 3 }) → 「直近60分 3件」 */
export function t(key: MsgKey, vars?: Record<string, string | number>): string {
  const s: string = ja[key];
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
