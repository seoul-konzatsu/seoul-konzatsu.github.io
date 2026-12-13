// トイレのデータ（data/toilets.json）の形と、開いている時間の読み取り。
// 収集（scripts/collect-toilets.ts）と画面（src/views/ToiletView.tsx）の両方で使う。

/**
 * 開いている時間。
 * - all: 24時間
 * - range: 毎日 o〜c（c が o 以下なら翌日まで。例 05:00〜翌01:00）。wd=true は平日（月〜金）だけ
 * - unknown: 表記から読み取れない（推測しない）
 */
export type Hours = { t: 'all' } | { t: 'range'; o: number; c: number; wd?: true } | { t: 'unknown' };

export interface Toilet {
  /** 名前（韓国語。公衆トイレは建物名、駅は「○○역」） */
  n: string;
  la: number;
  lo: number;
  /** 区（韓国語。例 중구） */
  g: string;
  h: Hours;
  /** 障害者用（多目的）トイレがある（データに書いてある時だけ） */
  acc?: true;
  /** 公衆トイレのある場所の種類（ソウル市データの「소재지 용도」。書いていなければ無し） */
  k?: ToiletKind;
  /** 民間の建物を開放しているトイレ（ソウル市データの「유형」が 민간개방） */
  pv?: true;
  /** 駅のトイレ（ソウル交通公社）: 路線・改札の内外・階・近い出口 */
  st?: {
    line: string;
    gate?: 'in' | 'out';
    floor?: string;
    exit?: string;
    /** 公式の日本語の駅名（ソウル交通公社「역명다국어표기」。例 ウルチロイック）。無い駅は韓国語のまま */
    ja?: string;
    /** 同じ駅の漢字表記（「한자」の列。日本で読める漢字だけのとき。括弧書きは外す）。例 乙支路入口 */
    kj?: string;
  };
}

/** ソウル市データの「소재지 용도」→ 短いコード。画面で日本語のラベルにする。表に無い値（기타 など）は付けない */
export const TOILET_KINDS = {
  공중화장실: 'wc',
  공공시설: 'public',
  '공원 및 하천변': 'park',
  업무시설: 'office',
  근생시설: 'shop',
  '주유소 및 충전소': 'gas',
  지하철: 'subway',
  체육시설: 'sports',
  병의원: 'clinic',
  종교시설: 'religion',
  교통시설: 'transport',
  교육시설: 'school',
  문화시설: 'culture',
  주거시설: 'housing',
} as const;
export type ToiletKind = (typeof TOILET_KINDS)[keyof typeof TOILET_KINDS];

export interface ToiletData {
  /** 収集した時刻（ISO） */
  updatedAt: string;
  items: Toilet[];
}

/** "06:00" → 360（分）。"24:00" は 1440 */
const toMin = (h: string, m: string) => Number(h) * 60 + Number(m);

/**
 * ソウル市・交通公社の開放時間の表記を読む。読める形だけ:
 * 「상시(24시간)」「정시(06:00~22:00)」「정시(09:00~18:00,평일)」「기타|05:00~익일01:00|」「05:00~24:00」。
 * 曜日ごとに違う・「営業時間内」などは unknown（推測しない）。
 */
export function parseHours(raw: string | undefined | null): Hours {
  if (!raw) return { t: 'unknown' };
  // 同じ表記が「|」で 2 回並ぶもの（例 05:00~24:00|05:00~24:00|）は 1 つにする
  const parts = [...new Set(raw.split('|').map((s) => s.trim()).filter(Boolean))];
  const s = parts.filter((p) => p !== '기타').join('|');
  if (s === '상시(24시간)') return { t: 'all' };
  const m = /^(?:정시)?\s*\(?\s*(\d{1,2}):(\d{2})\s*[~\-]\s*(익일)?\s*(\d{1,2}):(\d{2})\s*(,\s*평일)?\s*\)?$/.exec(s);
  if (!m) return { t: 'unknown' };
  const o = toMin(m[1], m[2]);
  const c = toMin(m[4], m[5]);
  if (o > 1440 || c > 1440 || Number(m[2]) > 59 || Number(m[5]) > 59) return { t: 'unknown' };
  if (o === 0 && c === 1440) return m[6] ? { t: 'range', o, c, wd: true } : { t: 'all' };
  if (o === c && !m[3]) return { t: 'unknown' };
  return m[6] ? { t: 'range', o, c, wd: true } : { t: 'range', o, c };
}

/**
 * いま開いているか（ソウル時間）。unknown は null（「時間不明」）。
 * 祝日はデータに無いので考えない。
 */
export function isOpenAt(h: Hours, kst: { day: number; min: number }): boolean | null {
  if (h.t === 'all') return true;
  if (h.t === 'unknown') return null;
  const inRange = (day: number, min: number) => {
    if (h.wd && (day === 0 || day === 6)) return false;
    return h.c > h.o ? min >= h.o && min < h.c : min >= h.o;
  };
  // 日をまたぐ時間（例 05:00〜翌01:00）の翌日側
  if (h.c <= h.o && kst.min < h.c) {
    const prev = (kst.day + 6) % 7;
    if (!(h.wd && (prev === 0 || prev === 6))) return true;
  }
  return inRange(kst.day, kst.min);
}

/** 2 点間の距離（m、球面近似） */
export function distanceM(a: { la: number; lo: number }, b: { la: number; lo: number }): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLa = (b.la - a.la) * rad;
  const dLo = (b.lo - a.lo) * rad;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.la * rad) * Math.cos(b.la * rad) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** ソウル市の範囲（外接する長方形。少し広め）。これより外の座標は誤りとして外す */
export const SEOUL_BOX = { laMin: 37.41, laMax: 37.72, loMin: 126.73, loMax: 127.27 };
export const inSeoul = (la: number, lo: number) =>
  la >= SEOUL_BOX.laMin && la <= SEOUL_BOX.laMax && lo >= SEOUL_BOX.loMin && lo <= SEOUL_BOX.loMax;
