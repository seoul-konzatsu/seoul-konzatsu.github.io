// 共有用の画像（og:image、1200×630）を作る → public/og.png
// 使い方: PUPPETEER_FROM=<puppeteer-core を入れたフォルダ>/ node scripts/make-og.ts
//   写真は使わず、文字とマスコット（public/mascot.svg）だけ。文字は端末の日本語フォント（Windows なら Yu Gothic UI など）
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const mascot = readFileSync('public/mascot.svg', 'utf8');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
  html,body{margin:0}
  body{width:1200px;height:630px;background:#1F4D3A;color:#fff;
    font-family:"Noto Sans JP","Yu Gothic UI","Yu Gothic","Hiragino Sans","Meiryo",sans-serif;
    display:flex;align-items:center;gap:56px;padding:0 88px;box-sizing:border-box;position:relative}
  .m{flex:none;width:340px;height:340px;border-radius:50%;background:#F7F8F5;display:flex;align-items:center;justify-content:center}
  .m svg{width:290px;height:auto;margin-left:14px}
  h1{margin:0;font-size:68px;line-height:1.25;font-weight:800;letter-spacing:.01em}
  p{margin:28px 0 0;font-size:34px;line-height:1.5;font-weight:700;color:#DDE9E2}
  .chips{display:flex;gap:14px;margin-top:30px}
  .chips span{border:2px solid #9EC2AF;border-radius:10px;padding:6px 18px;font-size:28px;font-weight:700;color:#fff}
  .url{position:absolute;right:56px;bottom:36px;font-size:24px;color:#9EC2AF;font-weight:700}
</style></head><body>
  <div class="m">${mascot}</div>
  <div>
    <h1>あなたの<br>「ソウル」メイト</h1>
    <p>ソウル旅行のおともに</p>
    <div class="chips"><span>いまの混雑</span><span>近くのトイレ</span><span>住所を韓国語に</span></div>
  </div>
  <div class="url">seoul-konzatsu.github.io</div>
</body></html>`;

const req = createRequire(process.env.PUPPETEER_FROM ?? import.meta.url);
const puppeteer = req('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
writeFileSync('public/og.png', await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } }));
await browser.close();
console.log('✓ public/og.png (1200×630)');
