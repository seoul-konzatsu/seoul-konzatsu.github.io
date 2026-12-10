// 0: 空いている / 1: ふつう / 2: やや混雑 / 3: 混雑
export type Level = 0 | 1 | 2 | 3;

export interface Forecast {
  /** ISO 8601 (+09:00) */
  t: string;
  lvl: Level;
  min: number;
  max: number;
}

export interface AreaNow {
  code: string;
  lvl: Level;
  min: number;
  max: number;
  /** 観測時刻 ISO 8601 (+09:00) */
  t: string;
  fc: Forecast[];
  /** このエリアの取得に最後に成功した時刻 ISO 8601 (UTC) */
  at: string;
  /** 今回の取得に失敗し、前回の値を残している */
  stale?: true;
}

export interface Snapshot {
  v: 2;
  /** 収集完了時刻 ISO 8601 (UTC) */
  updatedAt: string;
  areas: AreaNow[];
  /** 今回の取得に失敗したエリアコード（前回値を残したものも含む） */
  failed: string[];
}
