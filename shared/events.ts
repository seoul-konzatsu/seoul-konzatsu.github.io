// 「このエリアの予定」のデータ（data/events.json）。収集は scripts/collect-events.ts、配信は round.yml
// - 交通規制・集会: ソウル市「실시간 돌발 정보」（AccInfo）のうち 돌발유형 A10「집회및행사」だけ。3 時間に 1 回
// - イベント: ソウル市「문화행사 정보」（culturalEventInfo）。1 日 1 回
// どちらも 121 か所の公式の領域（public/data/areas.geojson）の中にある座標だけ、その場所に出す。
// 集会の中身（目的・主催など）は分類も推測もしない。データの場所・時間・規制の文だけを出す。

export interface Control {
  /** 開始・解除予定（+09:00 付き ISO） */
  s: string;
  e: string;
  /** 規制の内容（韓国語の原文。改行あり） */
  ko: string;
  /** 英語の原文（データにある時だけ） */
  en?: string;
  /** 内容の日本語（機械翻訳。訳せなかった時は無い） */
  ja?: string;
  /** 領域に入っている場所のコード */
  a: string[];
}

export interface CultureEvent {
  /** 行事名（韓国語の原文） */
  t: string;
  /** 行事名の日本語（機械翻訳。訳せなかった時は無い） */
  ja?: string;
  /** 期間（YYYY-MM-DD） */
  s: string;
  e: string;
  /** 無料なら true、有料なら false、不明なら無い */
  free?: boolean;
  /** 分類（データの CODENAME。例「전시/미술」） */
  cat: string;
  /** ソウル文化ポータルの詳細ページ */
  url: string;
  a: string[];
}

export interface EventsData {
  v: 1;
  /** 交通規制を最後に取れた時刻 */
  controlsAt: string | null;
  controls: Control[];
  /** イベントを最後に取れた時刻 */
  cultureAt: string | null;
  events: CultureEvent[];
  /** 行事名の翻訳に使ったサービス（無ければ翻訳なし） */
  mt?: 'DeepL';
}

/** これより古い交通規制は出さない（3 時間ごとの収集が 1 回抜けても出るように） */
export const CONTROLS_MAX_AGE_MS = 7 * 3600_000;
/** これより古いイベントの一覧は出さない */
export const CULTURE_MAX_AGE_MS = 3 * 24 * 3600_000;

/**
 * 交通規制の文に出てくる言葉の固定の訳（辞書）。原文にその言葉がある時だけラベルとして出す。
 * 集会の目的・主催などは判断しない（言葉があるかどうかだけ）。
 */
export const CONTROL_TERMS: { re: RegExp; ja: string }[] = [
  { re: /차\s*없는\s*거리/, ja: '歩行者天国' },
  { re: /집회/, ja: '集会' },
  { re: /행사/, ja: 'イベント' },
  { re: /훈련/, ja: '訓練' },
  { re: /통제/, ja: '通行規制' },
];
export const controlLabels = (ko: string): string[] => CONTROL_TERMS.filter((x) => x.re.test(ko)).map((x) => x.ja);

/** 終了日がこの範囲なら、実質的に期限のない「常設」（データでは 2099-12-31 など）。2100 年より後は入力の誤りかもしれないので日付のまま */
export const isPermanent = (e: { e: string }): boolean => e.e >= '2090-01-01' && e.e <= '2100-12-31';

/** 分類（CODENAME）の日本語ラベル。ここに無い分類は韓国語のまま出す */
export const CATEGORY_JA: Record<string, string> = {
  '전시/미술': '展示・美術',
  '교육/체험': '教育・体験',
  콘서트: 'コンサート',
  클래식: 'クラシック',
  연극: '演劇',
  무용: 'ダンス',
  국악: '韓国伝統音楽',
  '뮤지컬/오페라': 'ミュージカル・オペラ',
  '독주/독창회': 'リサイタル',
  영화: '映画',
  기타: 'その他',
  '축제-시민화합': '祭り（市民交流）',
  '축제-문화/예술': '祭り（文化・芸術）',
  '축제-관광/체육': '祭り（観光・スポーツ）',
  '축제-전통/역사': '祭り（伝統・歴史）',
  '축제-자연/경관': '祭り（自然・景観）',
  '축제-기타': '祭り（その他）',
};

/** 韓国時間の日付（YYYY-MM-DD） */
export function kstDate(t: number): string {
  return new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
}

// ---- 座標 ----

/**
 * GRS80 横メルカトル（中부원점: 38°N 127°E、加算値 X 200,000 / Y 500,000、縮尺 1。EPSG:5181）→ 経緯度。
 * 「실시간 돌발 정보」の grs80tm_x / grs80tm_y 用。式は Snyder「Map Projections」の逆変換。
 */
export function tm5181ToLngLat(x: number, y: number): [number, number] {
  const a = 6378137;
  const f = 1 / 298.257222101;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const lat0 = (38 * Math.PI) / 180;
  const lon0 = (127 * Math.PI) / 180;
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const mOf = (p: number) =>
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * p -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * p) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * p) -
      ((35 * e6) / 3072) * Math.sin(6 * p));
  const m = mOf(lat0) + (y - 500000);
  const mu = m / (a * (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const s = Math.sin(p1);
  const c = Math.cos(p1);
  const c1 = ep2 * c * c;
  const t1 = Math.tan(p1) ** 2;
  const n1 = a / Math.sqrt(1 - e2 * s * s);
  const r1 = (a * (1 - e2)) / (1 - e2 * s * s) ** 1.5;
  const d = (x - 200000) / n1;
  const lat =
    p1 -
    ((n1 * Math.tan(p1)) / r1) *
      (d ** 2 / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6) / 720);
  const lon =
    lon0 + (d - ((1 + 2 * t1 + c1) * d ** 3) / 6 + ((5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5) / 120) / c;
  return [(lon * 180) / Math.PI, (lat * 180) / Math.PI];
}

type Ring = number[][];
type Geometry = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
export interface AreaShapes {
  features: { properties: { code: string }; geometry: Geometry }[];
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 経緯度が入っている場所のコード（121 か所の公式の領域。重なっていれば複数） */
export function areasAt(shapes: AreaShapes, lng: number, lat: number): string[] {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return [];
  const out: string[] = [];
  for (const f of shapes.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    if (polys.some((p) => inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h)))) out.push(f.properties.code);
  }
  return out;
}
