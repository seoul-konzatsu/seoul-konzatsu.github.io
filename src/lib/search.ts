// 121 か所の検索（端末の中だけで処理。外部への問い合わせはしない）
// 日本語名・カタカナ読み・韓国語名のどれでも部分一致。
import { AREAS, type AreaMeta } from '../../shared/areas.ts';

/** 比べやすい形にそろえる: 全角/半角・大文字/小文字・カタカナ/ひらがな・空白や「・」の違いを無くす */
export function norm(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s・·.\-ー（）()]/g, '')
    .replace(/鍾/g, '鐘');
}

const INDEX = AREAS.map((a) => ({ a, keys: [a.ja, a.short, a.yomi, a.kana, a.ko].map(norm) }));

/** 部分一致した場所（先頭一致を先に、あとは元の順） */
export function searchAreas(q: string): AreaMeta[] {
  const n = norm(q);
  if (!n) return [];
  const hits = INDEX.filter((x) => x.keys.some((k) => k.includes(n)));
  const head = (x: (typeof INDEX)[number]) => (x.keys.some((k) => k.startsWith(n)) ? 0 : 1);
  return hits.sort((x, y) => head(x) - head(y)).map((x) => x.a);
}
