// 共有カード（Instagram ストーリー 9:16 = 1080×1920）を canvas で描く。
// ・上 250px / 下 300px はストーリーの UI が重なるので重要な情報を置かない
// ・押せそうな「ボタン」は描かない（画像なので押せない）
// ・数値は公式データのみ。「いつもの○倍」のような根拠のない比較は出さない
import type { AreaNow } from '../../shared/types.ts';
import type { AreaMeta } from '../../shared/areas.ts';
import { levelInfo } from './levels.ts';
import { fmtApprox, fmtHour, fmtJPDateTime, fmtWhen } from './format.ts';
import { t } from '../i18n/index.ts';

const EMOJI_BY_LEVEL = ['😌', '🙂', '😗', '🫠'];
import { outlook, pointAt, timeline } from './data.ts';

const W = 1080;
const H = 1920;
const FONT = '"Noto Sans JP", system-ui, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = 700, min = 40) {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxW || s <= min) return s;
    s -= 4;
  }
}

export async function renderShareCard(area: AreaNow, meta: AreaMeta): Promise<Blob> {
  const info = levelInfo(area.lvl);
  const casual = t(`share.casual.${area.lvl}`);
  const emoji = EMOJI_BY_LEVEL[area.lvl];
  await Promise.all(
    [700, 400].map((w) => document.fonts.load(`${w} 48px "Noto Sans JP"`, meta.short + meta.ja + casual + '混雑予報時間出典推定人口いまピーク落ち着く')),
  ).catch(() => {});

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.textBaseline = 'alphabetic';

  // 背景グラデーション（紫 → ピンク → オレンジ）
  const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
  g.addColorStop(0, '#3A2A6E');
  g.addColorStop(0.5, '#B4537E');
  g.addColorStop(1, '#F1A86E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const X = 80;
  const CW = W - X * 2;
  const white = (a: number) => `rgba(255,255,255,${a})`;

  // 場所チップ
  let y = 300;
  ctx.fillStyle = white(0.95);
  ctx.font = `700 40px ${FONT}`;
  const place = `${meta.short}・${t(`cat.${meta.cat}`)}`;
  ctx.fillText(place, X + 50, y);
  // ピン
  ctx.beginPath();
  ctx.arc(X + 16, y - 22, 14, Math.PI, 0);
  ctx.lineTo(X + 16, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#B4537E';
  ctx.beginPath();
  ctx.arc(X + 16, y - 22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = white(0.85);
  ctx.font = `400 34px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(t('share.observed', { date: fmtJPDateTime(area.t) }), W - X, y);
  ctx.textAlign = 'left';

  // 大見出し（くだけた表記 + 絵文字）
  y = 480;
  ctx.fillStyle = '#fff';
  const s = fit(ctx, casual, CW - 190, 168, 700, 96);
  ctx.fillText(casual, X, y);
  const tw = ctx.measureText(casual).width;
  ctx.font = `${Math.round(s * 0.85)}px ${EMOJI}`;
  ctx.fillText(emoji, X + tw + 24, y);

  y += 80;
  ctx.font = `400 40px ${FONT}`;
  ctx.fillStyle = white(0.92);
  ctx.fillText(t('share.official', { label: info.label, pop: fmtApprox(area.min, area.max) }), X, y);

  // 予報カード
  const bars = timeline(area);
  const cardY = 640;
  const cardH = 560;
  rr(ctx, X, cardY, CW, cardH, 44);
  ctx.fillStyle = white(0.16);
  ctx.fill();
  ctx.fillStyle = white(0.9);
  ctx.font = `700 38px ${FONT}`;
  ctx.fillText(t('share.chartTitle'), X + 48, cardY + 84);

  const chartTop = cardY + 130;
  const base = cardY + 390;
  const slot = (CW - 96) / Math.max(bars.length, 1);
  const bw = Math.min(56, slot - 14);
  const maxPop = Math.max(1, ...bars.map((b) => b.max));
  bars.forEach((b, i) => {
    const h = Math.max(16, (b.max / maxPop) * (base - chartTop));
    const x = X + 48 + i * slot + (slot - bw) / 2;
    ctx.fillStyle = b.now ? '#FFD45A' : white(0.88);
    rr(ctx, x, base - h, bw, h, 10);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = white(0.85);
      ctx.font = `400 28px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(b.now ? t('time.now') : fmtHour(b.t), x + bw / 2, base + 48);
      ctx.textAlign = 'left';
    }
  });
  const hint = outlook(area, pointAt(area, 0), Date.parse(area.t));
  ctx.fillStyle = '#fff';
  fit(ctx, hint, CW - 96, 40, 700, 28);
  ctx.fillText(hint, X + 48, cardY + cardH - 52);

  // 下の2タイル（ピーク / いちばん空く時間）— 予報と同じデータから計算
  const fc = bars.filter((b) => !b.now);
  const peak = fc.reduce<(typeof fc)[number] | null>((m, b) => (!m || b.max > m.max ? b : m), null);
  const calm = fc.reduce<(typeof fc)[number] | null>((m, b) => (!m || b.max < m.max ? b : m), null);
  const tiles: [string, string][] = [
    [t('share.peak'), peak ? t('time.around', { when: fmtWhen(peak.t, area.t) }) : '—'],
    [t('share.calm'), calm ? t('time.around', { when: fmtWhen(calm.t, area.t) }) : '—'],
  ];
  const tY = cardY + cardH + 36;
  const tW = (CW - 32) / 2;
  tiles.forEach(([k, v], i) => {
    const x = X + i * (tW + 32);
    rr(ctx, x, tY, tW, 180, 40);
    ctx.fillStyle = white(0.16);
    ctx.fill();
    ctx.fillStyle = white(0.85);
    ctx.font = `400 32px ${FONT}`;
    ctx.fillText(k, x + 40, tY + 66);
    ctx.fillStyle = '#fff';
    fit(ctx, v, tW - 80, 64, 700, 40);
    ctx.fillText(v, x + 40, tY + 144);
  });

  // フッター（下 300px のストーリー UI より上に置く）
  let fy = 1512;
  ctx.fillStyle = '#fff';
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText(t('app.name'), X, fy);
  ctx.font = `400 30px ${FONT}`;
  ctx.fillStyle = white(0.85);
  ctx.textAlign = 'right';
  ctx.fillText(location.host, W - X, fy);
  ctx.textAlign = 'left';
  fy += 56;
  ctx.font = `400 28px ${FONT}`;
  ctx.fillText(t('share.source'), X, fy);
  fy += 44;
  ctx.fillText(t('source.popNote'), X, fy);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
}

export async function shareImage(blob: Blob, filename: string, text: string, url: string) {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  return downloadImage(blob, filename);
}

export function downloadImage(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'downloaded';
}
