// data-src/（scripts/extract-addr-src.ts で取り出した元データ）から、住所変換用のデータ shared/addr-data.ts を作る。
//
//   node scripts/build-addr-data.ts
//
// 入れるもの:
//  - GU: ソウル 25 区と、その法定洞（公共データポータル「국토교통부_전국 법정동」のソウル分そのまま）
//  - HANJA: 漢字 → 韓国語の音。法定洞・区名に出てくる音だけを残す（それ以外の音は照合に使えないため）
//    音の出どころ: Unihan kHangul。日本の新字体は OpenCC で旧字体に、略字は Unihan kTraditionalVariant で
//    繁体字に置き換えた字の kHangul も足す。語頭の音の変化（頭音法則: 림→임, 로→노 など）も候補に足す。
import { readFileSync, writeFileSync } from 'node:fs';

const rows = (f: string) =>
  readFileSync(f, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'));
const head = (f: string) =>
  readFileSync(f, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.startsWith('#'))
    .map((l) => l.replace(/^#\s*/, ''));
const ch = (u: string) => String.fromCodePoint(parseInt(u.replace(/^U\+/, ''), 16));

// ---- 法定洞 ----
const GU: Record<string, string[]> = {};
for (const line of rows('data-src/bjd/seoul.tsv').slice(1)) {
  const [code, name] = line.split('\t');
  const [, gu, dong, extra] = name.split(' ');
  if (extra) throw new Error('想定外の法定洞名: ' + name);
  if (!gu) continue; // 서울특별시
  if (!/^[가-힣]+구$/.test(gu)) throw new Error('区名が想定外: ' + name);
  GU[gu] ??= [];
  if (dong) {
    if (!/^[가-힣]+(\d+[가동])?$/.test(dong)) throw new Error('洞名が想定外: ' + name + ' ' + code);
    GU[gu].push(dong);
  }
}
const guCount = Object.keys(GU).length;
const dongCount = Object.values(GU).reduce((n, d) => n + d.length, 0);
if (guCount !== 25) throw new Error(`区の数が 25 ではありません: ${guCount}`);

// 法定洞・区名に出てくる音
const used = new Set<string>();
for (const [gu, dongs] of Object.entries(GU)) for (const n of [gu, ...dongs]) for (const s of n.replace(/\d/g, '')) used.add(s);

// ---- 漢字の音 ----
const kHangul = new Map<string, string[]>();
for (const line of rows('data-src/hanja/khangul.tsv')) {
  const [u, field, value] = line.split('\t');
  if (field !== 'kHangul') continue;
  kHangul.set(ch(u), value.split(' ').map((x) => x.split(':')[0]));
}
const alt = new Map<string, Set<string>>(); // 字 → 置き換え先の字
const addAlt = (from: string, to: string) => {
  if (from === to) return;
  if (!alt.has(from)) alt.set(from, new Set());
  alt.get(from)!.add(to);
};
for (const line of rows('data-src/hanja/traditional-variants.tsv')) {
  const [u, field, value] = line.split('\t');
  if (field !== 'kTraditionalVariant') continue;
  for (const v of value.split(' ')) addAlt(ch(u), ch(v.split('<')[0]));
}
for (const line of rows('data-src/hanja/jp-shinjitai.tsv')) {
  const [from, to] = line.split('\t');
  if (!from || !to) continue;
  for (const v of to.split(' ')) addAlt(from, v);
}

// 頭音法則の候補: ㄹ→ㄴ、（ㄹ/ㄴ）+ ㅣ,ㅑ,ㅕ,ㅛ,ㅠ,ㅖ → ㅇ
const IY = new Set([20, 2, 6, 12, 17, 7]); // 中声の番号: ㅣ ㅑ ㅕ ㅛ ㅠ ㅖ
function dueum(s: string): string[] {
  const c = s.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return [s];
  const cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28;
  const make = (ch0: number) => String.fromCharCode(0xac00 + ch0 * 588 + jung * 28 + jong);
  const out = [s];
  const R = 5, N = 2, O = 11; // ㄹ ㄴ ㅇ
  if (cho === R) out.push(IY.has(jung) ? make(O) : make(N));
  if (cho === N && IY.has(jung)) out.push(make(O));
  return out;
}

const HANJA: Record<string, string> = {}; // 字 → 音の並び（確認用）
const chars = new Set([...kHangul.keys(), ...alt.keys()]);
for (const c of chars) {
  const src = [c, ...(alt.get(c) ?? [])];
  const rs = new Set<string>();
  for (const x of src) for (const r of kHangul.get(x) ?? []) for (const v of dueum(r)) if (used.has(v)) rs.add(v);
  if (rs.size) HANJA[c] = [...rs].sort().join('');
}

// 音 → その音を持つ字の並び（字ごとに持つより小さい）
const BY: Record<string, string> = {};
for (const [c, rs] of Object.entries(HANJA)) for (const r of rs) BY[r] = (BY[r] ?? '') + c;
for (const r of Object.keys(BY)) BY[r] = [...BY[r]].sort().join('');

const meta = {
  bjd: head('data-src/bjd/seoul.tsv').join(' / '),
  kHangul: head('data-src/hanja/khangul.tsv')[0],
  traditional: head('data-src/hanja/traditional-variants.tsv')[0],
  shinjitai: 'OpenCC JPShinjitaiCharacters.txt (Apache-2.0)',
};

const out = `// 自動生成: node scripts/build-addr-data.ts （手で編集しない）
// 出典とライセンスは docs/naver-address.md と public/licenses.txt を参照。
export const ADDR_META = ${JSON.stringify(meta, null, 2)} as const;

/** 区名 → 法定洞（公式一覧。${guCount} 区・${dongCount} 法定洞） */
export const GU: Record<string, string[]> = ${JSON.stringify(GU)};

/** 韓国語の音 → その音で読む漢字（法定洞・区名に出てくる音だけ） */
export const READINGS: Record<string, string> = ${JSON.stringify(BY)};
`;
writeFileSync('shared/addr-data.ts', out);
console.log(`区 ${guCount} / 法定洞 ${dongCount} / 使う音 ${used.size} / 漢字 ${Object.keys(HANJA).length} / ${Math.round(Buffer.byteLength(out) / 1024)} KB`);
