// 住所変換用の元データを、配布元のファイルから必要な部分だけ取り出して data-src/ に置く（一度だけ手で実行）。
//
//   node scripts/extract-addr-src.ts <Unihan を展開したフォルダ> <OpenCC JPShinjitaiCharacters.txt> <公共データポータルの法定洞 CSV>
//
// 取得元（取得日・版は各出力ファイルの先頭に書く）:
//  - Unihan（Unicode 18.0）: https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip  … Unicode License V3
//  - OpenCC JPShinjitaiCharacters.txt: https://github.com/BYVoid/OpenCC  … Apache-2.0
//  - 法定洞: 公共データポータル「국토교통부_전국 법정동」 https://www.data.go.kr/data/15063424/fileData.do
//    （이용허락범위 제한 없음。行政安全部 行政標準コード管理システムの法定洞コードをもとにしたもの。現存のみ）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [unihanDir, openccFile, bjdCsv, fetchedAt = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!unihanDir || !openccFile || !bjdCsv) {
  console.error('usage: node scripts/extract-addr-src.ts <unihanDir> <JPShinjitaiCharacters.txt> <법정동 CSV> [取得日]');
  process.exit(1);
}

const lines = (f: string) => readFileSync(f, 'utf8').split(/\r?\n/);
const version = (f: string) => lines(f).find((l) => l.startsWith('# Unicode Version'))?.replace(/^#\s*/, '') ?? '版不明';
mkdirSync('data-src/hanja', { recursive: true });
mkdirSync('data-src/bjd', { recursive: true });

// 1) kHangul（漢字の韓国語の音）
const readings = join(unihanDir, 'Unihan_Readings.txt');
const kHangul = lines(readings).filter((l) => /^U\+[0-9A-F]+\tkHangul\t/.test(l));
writeFileSync(
  'data-src/hanja/khangul.tsv',
  [
    `# Unihan kHangul（${version(readings)}）取得 ${fetchedAt}`,
    '# 出典: https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip （Unicode License V3: data-src/hanja/LICENSE-Unicode.txt）',
    ...kHangul,
    '',
  ].join('\n'),
);

// 2) kTraditionalVariant（簡体字・略字 → 繁体字。区 → 區 のように日本の字体と重なるものがある）
const variants = join(unihanDir, 'Unihan_Variants.txt');
const trad = lines(variants).filter((l) => /^U\+[0-9A-F]+\tkTraditionalVariant\t/.test(l));
writeFileSync(
  'data-src/hanja/traditional-variants.tsv',
  [
    `# Unihan kTraditionalVariant（${version(variants)}）取得 ${fetchedAt}`,
    '# 出典: https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip （Unicode License V3: data-src/hanja/LICENSE-Unicode.txt）',
    ...trad,
    '',
  ].join('\n'),
);

// 3) 日本の新字体 → 旧字体（OpenCC。ファイルはそのまま写す）
writeFileSync('data-src/hanja/jp-shinjitai.tsv', readFileSync(openccFile, 'utf8'));

// 4) 法定洞（ソウル）: CSV（法定洞コード,市道名,市郡区名,邑面洞名,里名,順番,生成日）
const csv = readFileSync(bjdCsv, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
const header = csv[0].split(',');
if (header.slice(0, 5).join(',') !== '법정동코드,시도명,시군구명,읍면동명,리명') throw new Error('CSV の見出しが想定と違います: ' + csv[0]);
const body = csv
  .slice(1)
  .map((l) => l.split(','))
  .filter((c) => c[0].startsWith('11'))
  .map((c) => {
    if (c.length !== header.length || !/^11\d{8}$/.test(c[0]) || c[1] !== '서울특별시') throw new Error('想定外の行: ' + c.join(','));
    return [c[0], c.slice(1, 5).filter(Boolean).join(' ')];
  });
writeFileSync(
  'data-src/bjd/seoul.tsv',
  [
    `# 법정동（서울특별시, 현존） 取得 ${fetchedAt}  ${body.length} 行`,
    '# 出典: 공공데이터포털「국토교통부_전국 법정동」 https://www.data.go.kr/data/15063424/fileData.do （이용허락범위 제한 없음）',
    '법정동코드\t법정동명',
    ...body.map((r) => `${r[0]}\t${r[1]}`),
    '',
  ].join('\n'),
);

console.log(`kHangul ${kHangul.length} / traditional ${trad.length} / 법정동 ${body.length}`);
