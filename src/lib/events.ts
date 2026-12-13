import { useEffect, useState } from 'preact/hooks';
import { CONTROLS_MAX_AGE_MS, CULTURE_MAX_AGE_MS, isPermanent, kstDate, type Control, type CultureEvent, type EventsData } from '../../shared/events.ts';

/** 「このエリアの予定」のデータ（自分たちのサイトの静的 JSON。3 時間ごとに作り直す） */
let cache: Promise<EventsData> | null = null;
function loadEvents(): Promise<EventsData> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/events.json?t=${Date.now()}`, { cache: 'no-store' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<EventsData>;
    })
    .then((d) => {
      if (d?.v !== 1 || !Array.isArray(d.controls) || !Array.isArray(d.events)) throw new Error('SHAPE');
      return d;
    })
    .catch((e) => {
      cache = null; // 次に画面を開いた時にもう一度読む
      throw e;
    });
  return cache;
}

/** null = 読み込み中、'error' = 読めなかった */
export function useEvents(): EventsData | null | 'error' {
  const [d, setD] = useState<EventsData | null | 'error'>(null);
  useEffect(() => {
    let live = true;
    loadEvents().then(
      (x) => live && setD(x),
      () => live && setD('error'),
    );
    return () => {
      live = false;
    };
  }, []);
  return d;
}

export interface AreaSchedule {
  /** null = データが古いので出さない */
  controls: Control[] | null;
  events: CultureEvent[] | null;
}

/** 場所ごとの予定。今日（韓国時間）に掛かっていて終わっていない規制、今日以降に終わるイベントだけ */
export function scheduleOf(d: EventsData, code: string, now: number): AreaSchedule {
  const today = kstDate(now);
  const dayEnd = Date.parse(`${today}T24:00:00+09:00`);
  const fresh = (at: string | null, max: number) => !!at && now - Date.parse(at) <= max;
  const controls = fresh(d.controlsAt, CONTROLS_MAX_AGE_MS)
    ? d.controls.filter((c) => c.a.includes(code) && Date.parse(c.e) > now && Date.parse(c.s) < dayEnd)
    : null;
  const events = fresh(d.cultureAt, CULTURE_MAX_AGE_MS)
    ? d.events
        .filter((e) => e.a.includes(code) && e.e >= today)
        // 期間のあるものを先に（常設は後ろ）。その中で開催中を先に、それから始まる日の順
        .sort(
          (x, y) =>
            Number(isPermanent(x)) - Number(isPermanent(y)) ||
            Number(x.s > today) - Number(y.s > today) ||
            x.s.localeCompare(y.s) ||
            x.e.localeCompare(y.e),
        )
    : null;
  return { controls, events };
}

/** 今日、交通規制・集会がある場所（ホームのお知らせ用）。データが古ければ空 */
export function controlAreasToday(d: EventsData, now: number): string[] {
  if (!d.controlsAt || now - Date.parse(d.controlsAt) > CONTROLS_MAX_AGE_MS) return [];
  const dayEnd = Date.parse(`${kstDate(now)}T24:00:00+09:00`);
  const live = d.controls.filter((c) => Date.parse(c.e) > now && Date.parse(c.s) < dayEnd);
  return [...new Set(live.flatMap((c) => c.a))];
}

// ---- 表示用の書式（データの時刻はすべて韓国時間 +09:00） ----
const md = (ymd: string) => `${+ymd.slice(5, 7)}/${+ymd.slice(8, 10)}`;

/** 「12:00〜18:00」、日をまたぐ・今日以外なら「12/12 14:00〜12/13 22:00」 */
export function fmtControlTime(c: Control, now: number): string {
  const today = kstDate(now);
  const sd = c.s.slice(0, 10);
  const ed = c.e.slice(0, 10);
  const st = c.s.slice(11, 16);
  const et = c.e.slice(11, 16);
  if (sd === today && ed === today) return `${st}〜${et}`;
  return `${md(sd)} ${st}〜${md(ed)} ${et}`;
}

/** 常設なら null（画面では「常設」）。「12/11〜1/31」。今年以外の年が入る時は年も付ける。1 日だけなら「1/21」 */
export function fmtPeriod(e: CultureEvent, now: number): string | null {
  if (isPermanent(e)) return null;
  const y = kstDate(now).slice(0, 4);
  const one = (d: string) => (d.slice(0, 4) === y ? md(d) : `${d.slice(0, 4)}/${md(d)}`);
  return e.s === e.e ? one(e.s) : `${one(e.s)}〜${one(e.e)}`;
}
