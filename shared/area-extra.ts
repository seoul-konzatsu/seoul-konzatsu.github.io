// 場所ごとの追加情報。検証済みのデータだけを入れる（推測で埋めない）。

/** 詳細画面の上部に任意で出す写真。権利を確認したものだけ */
export interface AreaPhoto {
  src: string;
  alt: string;
  credit: string;
}

/** いまは空（写真は使わない）。入れた場所だけ詳細画面の上部に表示される */
export const AREA_PHOTOS: Record<string, AreaPhoto> = {};
