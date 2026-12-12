// ホーム・地図の「エリアタブ」用の地域区分。
//
// 区分の基準: ソウル市の「2030 ソウル生活圏計画」の 5 圏域（都心圏・西北圏・東北圏・東南圏・西南圏）。
// 各圏域に含まれる自治区（구）は公式区分どおり。
// ただしソウル市の「主要121か所」データには自治区の項目が無いので、各場所の自治区は
// 場所名と領域の中心座標（public/data/areas.geojson の cx, cy）から割り当てた（下の GU）。
// 2 つの区にまたがる場所は、同じ圏域ならその圏域、違う圏域なら中心座標側の区にしている（BORDER に記載）。
// 一覧は docs/area-regions.md にも出力してある（node scripts/area-regions.ts）。

export type RegionId = 'center' | 'northwest' | 'southeast' | 'northeast' | 'southwest';

export interface Region {
  id: RegionId;
  /** タブの表記（代表的な地名 2 つ。「・」の前が 1 行目、後ろが 2 行目） */
  ja: string;
  /** タブの小さい表記（圏域名） */
  zone: string;
  /** 圏域に含まれる自治区（公式区分） */
  gu: string[];
}

export const REGIONS: Region[] = [
  { id: 'center', ja: '明洞・鍾路', zone: '都心', gu: ['종로구', '중구', '용산구'] },
  { id: 'northwest', ja: '弘大・新村', zone: '西北', gu: ['마포구', '서대문구', '은평구'] },
  { id: 'southeast', ja: '江南・蚕室', zone: '東南', gu: ['강남구', '서초구', '송파구', '강동구'] },
  { id: 'northeast', ja: '聖水・建大', zone: '東北', gu: ['성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구', '노원구'] },
  { id: 'southwest', ja: '汝矣島・永登浦', zone: '西南', gu: ['영등포구', '구로구', '금천구', '강서구', '양천구', '동작구', '관악구'] },
];

/** 各場所の自治区（主となる区）。ソウル市外のものは市町名 */
export const GU: Record<string, string> = {
  POI001: '강남구', POI002: '중구', POI003: '중구', POI004: '용산구', POI005: '송파구', POI006: '종로구',
  POI007: '마포구', POI008: '종로구', POI009: '종로구', POI010: '종로구', POI011: '강동구', POI012: '종로구',
  POI013: '금천구', POI014: '강남구', POI015: '광진구', POI016: '강동구', POI017: '서초구', POI018: '서초구',
  POI019: '구로구', POI020: '구로구', POI021: '광진구', POI023: '영등포구', POI024: '종로구', POI025: '성동구',
  POI026: '강북구', POI027: '강서구', POI029: '동작구', POI030: '용산구', POI031: '관악구', POI032: '강서구',
  POI033: '중구', POI034: '강남구', POI035: '성북구', POI036: '강북구', POI037: '강남구', POI038: '구로구',
  POI039: '관악구', POI040: '서대문구', POI041: '서초구', POI042: '강남구', POI043: '은평구', POI044: '양천구',
  POI045: '성동구', POI046: '용산구', POI047: '용산구', POI048: '송파구', POI049: '동대문구', POI050: '강동구',
  POI051: '동작구', POI052: '중구', POI053: '마포구', POI054: '종로구', POI055: '마포구', POI056: '동대문구',
  POI058: '송파구', POI059: '강남구', POI060: '종로구', POI061: '강서구', POI063: '동작구', POI064: '중구',
  POI066: '종로구', POI067: '종로구', POI068: '성동구', POI070: '도봉구', POI071: '강남구', POI072: '영등포구',
  POI073: '마포구', POI074: '영등포구', POI076: '용산구', POI077: '용산구', POI078: '종로구', POI079: '도봉구',
  POI080: '강남구', POI081: '동대문구', POI082: '용산구', POI083: '중구', POI084: '마포구', POI085: '강서구',
  POI086: '구로구', POI087: '광진구', POI088: '종로구', POI089: '용산구', POI090: '마포구', POI091: '중구',
  POI092: '용산구', POI093: '광진구', POI094: '마포구', POI095: '서초구', POI096: '강북구', POI098: '서초구',
  POI100: '과천시', POI101: '성동구', POI102: '광진구', POI103: '영등포구', POI104: '광진구', POI105: '영등포구',
  POI106: '마포구', POI107: '성동구', POI108: '용산구', POI109: '송파구', POI110: '송파구', POI111: '서초구',
  POI112: '서초구', POI114: '중구', POI115: '중구', POI116: '종로구', POI117: '양천구', POI118: '송파구',
  POI119: '송파구', POI120: '송파구', POI121: '송파구', POI122: '서대문구', POI123: '동작구', POI124: '서대문구',
  POI125: '양천구', POI126: '영등포구', POI127: '송파구', POI128: '서대문구', POI129: '종로구', POI130: '중구',
  POI131: '중구',
};

/** 区の境目にあり、割り当てに判断が入ったもの（レビュー用） */
export const BORDER: Record<string, string> = {
  POI029: '사당역は동작구・관악구・서초구の境。中心座標が동작구側のため西南',
  POI052: '충정로역は중구・서대문구の境。中心座標が중구側のため都心',
  POI100: '서울대공원は경기도 과천시（ソウル市外）。隣接する東南に含める',
};

const ZONE_OF_GU: Record<string, RegionId> = Object.fromEntries(REGIONS.flatMap((r) => r.gu.map((g) => [g, r.id])));
ZONE_OF_GU['과천시'] = 'southeast';

export const regionOf = (code: string): RegionId | undefined => ZONE_OF_GU[GU[code]];
export const REGION_BY_ID: Record<RegionId, Region> = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, Region>;
