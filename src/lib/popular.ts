// ホームの「人気エリア」と地図ラベルの優先順位（日本人旅行者に人気の順。仮説として運用し、利用データで見直す）
export const POPULAR: string[] = [
  'POI003', // 明洞
  'POI068', // 聖水カフェ通り
  'POI007', // 弘大
  'POI008', // 景福宮
  'POI014', // 江南駅
  'POI083', // DDP
  'POI078', // 仁寺洞
  'POI066', // 北村韓屋村
  'POI004', // 梨泰院
  'POI116', // 益善洞
  'POI071', // 狎鴎亭ロデオ
  'POI059', // カロスキル
  'POI120', // ロッテワールドタワー・石村湖
  'POI115', // 南大門市場
  'POI060', // 広蔵市場
  'POI073', // 延南洞
  'POI105', // 汝矣島漢江公園
  'POI088', // 光化門広場
  'POI091', // 南山公園
  'POI122', // 新村スター広場
];

export const POPULAR_RANK: Record<string, number> = Object.fromEntries(POPULAR.map((c, i) => [c, i]));
export const HOME_POPULAR_COUNT = 10;
