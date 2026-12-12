// エリアタブの地域区分を一覧にして docs/area-regions.md に書き出す（レビュー用）。
// 使い方: node scripts/area-regions.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { AREAS } from '../shared/areas.ts';
import { BORDER, GU, REGIONS, regionOf } from '../shared/regions.ts';

const geo = JSON.parse(readFileSync('public/data/areas.geojson', 'utf8')) as {
  features: { properties: { code: string; cx: number; cy: number } }[];
};
const center = new Map(geo.features.map((f) => [f.properties.code, f.properties]));

const missing = AREAS.filter((a) => !regionOf(a.code));
if (missing.length) {
  console.error('地域が決まらない場所:', missing.map((a) => a.code).join(', '));
  process.exit(1);
}

const lines: string[] = [
  '# エリアタブの地域区分',
  '',
  '- 基準: ソウル市「2030 ソウル生活圏計画」の 5 圏域（都心・西北・東北・東南・西南）と、各圏域に含まれる自治区（公式区分）。',
  '- ソウル市「主要121か所」データには自治区の項目が無いため、各場所の自治区は場所名と領域の中心座標から割り当てた（shared/regions.ts の GU）。',
  '- 区の境目にある場所は「備考」に判断を書いた。',
  '- このファイルは `node scripts/area-regions.ts` で再生成できる。',
  '',
];
for (const r of REGIONS) {
  const items = AREAS.filter((a) => regionOf(a.code) === r.id);
  lines.push(`## ${r.ja}（${r.zone}）— ${items.length}か所`, '', `自治区: ${r.gu.join('・')}`, '', '| コード | 韓国語名 | 表示名 | 自治区 | 中心座標 | 備考 |', '|---|---|---|---|---|---|');
  for (const a of items) {
    const c = center.get(a.code);
    lines.push(`| ${a.code} | ${a.ko} | ${a.short} | ${GU[a.code]} | ${c ? `${c.cx.toFixed(3)}, ${c.cy.toFixed(3)}` : '—'} | ${BORDER[a.code] ?? ''} |`);
  }
  lines.push('');
}
writeFileSync('docs/area-regions.md', lines.join('\n'));
console.log(REGIONS.map((r) => `${r.ja}(${r.zone}) ${AREAS.filter((a) => regionOf(a.code) === r.id).length}`).join(' / '), `計 ${AREAS.length}`);
