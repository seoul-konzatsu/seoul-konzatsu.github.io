import { t } from '../i18n/index.ts';

const TZ = 'Asia/Seoul';

/** 16000 → "1.6万", 5000 → "5,000" */
export function fmtPop(n: number): string {
  if (n >= 10000) {
    const v = n / 10000;
    return t('pop.man', { n: v >= 10 ? Math.round(v) : Math.round(v * 10) / 10 });
  }
  return n.toLocaleString('ja-JP');
}

const hm = new Intl.DateTimeFormat('ja-JP', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hOnly = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false });
const jpDate = new Intl.DateTimeFormat('ja-JP', { timeZone: TZ, month: 'long', day: 'numeric' });

export const fmtHM = (iso: string | number) => hm.format(new Date(iso));
/** ソウル時間の「時」（0〜23） */
export const kstHour = (iso: string | number) => Number(hOnly.format(new Date(iso))) % 24;
const kstDay = (iso: string | number) => ymd.format(new Date(iso));

/** 「23時」 */
export const fmtHour = (iso: string | number) => t('time.hour', { h: kstHour(iso) });

/** 基準日（ソウル時間）より後の日付なら「明日」を付ける: 「明日10時」 */
export function fmtWhen(iso: string | number, ref: string | number = Date.now()): string {
  const h = fmtHour(iso);
  return kstDay(iso) > kstDay(ref) ? `${t('time.tomorrow')}${h}` : h;
}

/** 「3分前」など */
export function fmtAgo(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (m < 1) return t('time.justNow');
  if (m < 60) return t('time.minAgo', { n: m });
  return t('time.hourAgo', { n: Math.floor(m / 60) });
}

/** すべての画面で共通の更新表記: 「22:05時点（40分前）」 */
export const fmtAsOf = (iso: string, now = Date.now()) => t('time.asOf', { hm: fmtHM(iso), ago: fmtAgo(iso, now) });

/** 共有画像用: 「12月10日 21:50」 */
export const fmtJPDateTime = (iso: string | number) => `${jpDate.format(new Date(iso))} ${hm.format(new Date(iso))}`;

/** 検索用: カタカナ→ひらがな、全角英数→半角、小文字化、空白・記号除去 */
export function normalizeQuery(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s・·()（）\-_]/g, '');
}

/** 「約1.6〜1.8万人」「約7,000〜7,500人」 */
export function fmtApprox(min: number, max: number): string {
  if (!min && !max) return '—';
  if (min >= 10000 && max >= 10000) {
    const f = (n: number) => {
      const v = n / 10000;
      return String(v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
    };
    return t('pop.approxMan', { min: f(min), max: f(max) });
  }
  return t('pop.approx', { min: fmtPop(min), max: fmtPop(max) });
}

/** 夜間（21時〜翌5時）か */
export function isNight(now = Date.now()): boolean {
  const h = kstHour(now);
  return h >= 21 || h < 5;
}
