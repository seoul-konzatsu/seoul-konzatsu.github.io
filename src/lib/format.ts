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
export const kstDay = (iso: string | number) => ymd.format(new Date(iso));

/** 「23時」 */
export const fmtHour = (iso: string | number) => t('time.hour', { h: kstHour(iso) });

/** 基準日（ソウル時間）より後の日付なら「翌」を付ける: 「翌0時」（どの画面もこの表記にそろえる） */
export const fmtWhen = (iso: string | number, ref: string | number = Date.now()) => fmtSpanHour(iso, ref);

/** 時間帯の中の時刻: 基準日（ソウル時間）より後の日付なら「翌」を付ける: 「翌2時」 */
/** 「16時」「翌4時」（いまの日付が基準） */
export const fmtSpanEnd = (iso: string | number, ref: string | number) => fmtSpanHour(iso, ref);
const fmtSpanHour = (iso: string | number, ref: string | number) =>
  kstDay(iso) > kstDay(ref) ? `${t('time.nextDay')}${fmtHour(iso)}` : fmtHour(iso);

/**
 * 「ゆったり」の時間帯の表記。予報のある範囲の中だけで言う（範囲の外の時刻は書かない）。
 * 予報の最後まで続く: 「21時以降」「いまからずっと」 / 途中で終わる: 「21時〜23時」「いま〜23時」 / 1 時間だけ: 「21時」「いま」
 */
export function fmtCalm(r: { first: number; last: number; fromNow: boolean; toEnd: boolean }, ref: string | number = Date.now()): string {
  const a = r.fromNow ? t('time.now') : fmtSpanHour(r.first, ref);
  if (r.toEnd) return r.fromNow ? t('time.fromNowOn') : t('time.after', { h: a });
  if (r.first === r.last) return a;
  return `${a}〜${fmtSpanHour(r.last, ref)}`;
}

/** 時間帯の表記「23時〜翌2時」「翌1時〜3時」（いまの日付が基準）。同じ時刻なら「23時」 */
export function fmtSpan(first: string | number, last: string | number, ref: string | number = Date.now()): string {
  const a = fmtSpanHour(first, ref);
  if (kstDay(first) === kstDay(last) && kstHour(first) === kstHour(last)) return a;
  const b = kstDay(last) > kstDay(first) ? fmtSpanHour(last, first) : fmtHour(last);
  return `${a}〜${b}`;
}

/** 共有画像用: 「12月10日 21:50」 */
export const fmtJPDateTime = (iso: string | number) => `${jpDate.format(new Date(iso))} ${hm.format(new Date(iso))}`;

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

