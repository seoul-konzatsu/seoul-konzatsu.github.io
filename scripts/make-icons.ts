// アプリアイコン・favicon を public/mascot.svg（マスコットのカッチ）から作る
// 使い方: PUPPETEER_FROM=<puppeteer-core を入れたフォルダ>/ node scripts/make-icons.ts
//   SVG を PNG にするのに Chrome（puppeteer-core）を使う。プロジェクトの依存には入れていない。
//   CHROME_PATH で Chrome の場所を変えられる。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const BG = '#F7F8F5';
const inner = readFileSync('public/mascot.svg', 'utf8')
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '');
// 絵の範囲（尾・足・羽を含む）: x 40〜216, y 22〜184
const ART = { x: 40, y: 22, w: 176, h: 162 };

/** 正方形のアイコン。art = 絵の幅が全体に占める割合、round = 角丸の半径の割合 */
function iconSvg(size: number, art: number, round: number): string {
  const w = size * art;
  const h = (w * ART.h) / ART.w;
  const x = (size - w) / 2;
  const y = (size - h) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
<rect width="${size}" height="${size}" rx="${size * round}" fill="${BG}"/>
<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${ART.x} ${ART.y} ${ART.w} ${ART.h}">${inner}</svg>
</svg>`;
}

const OUT: { file: string; size: number; art: number; round: number }[] = [
  // ブラウザのタブ: 小さいので絵を大きめに
  { file: 'favicon-16.png', size: 16, art: 0.96, round: 0.2 },
  { file: 'favicon-32.png', size: 32, art: 0.92, round: 0.2 },
  // iOS は自分で角を丸めるので四角のまま
  { file: 'apple-touch-icon.png', size: 180, art: 0.76, round: 0 },
  { file: 'icon-192.png', size: 192, art: 0.76, round: 0 },
  { file: 'icon-512.png', size: 512, art: 0.76, round: 0 },
  // maskable: 端末が円などに切り抜くので、中央 80% の円に収まるように小さめ
  { file: 'icon-maskable-512.png', size: 512, art: 0.6, round: 0 },
];

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon.svg', iconSvg(64, 0.92, 0.2));

const req = createRequire(process.env.PUPPETEER_FROM ?? import.meta.url);
const puppeteer = req('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage();
for (const o of OUT) {
  await page.setViewport({ width: o.size, height: o.size, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${iconSvg(o.size, o.art, o.round)}</body></html>`);
  writeFileSync(`public/icons/${o.file}`, await page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: o.size, height: o.size } }));
}
await browser.close();
console.log(`✓ public/icons/: icon.svg, ${OUT.map((o) => o.file).join(', ')}`);
