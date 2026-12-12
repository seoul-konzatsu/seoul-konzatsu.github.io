// 共有カード（1080×1350, 4:5）を canvas で描く。写真・グラデーション・絵文字は使わない。
// 背景はいまの混雑の色。文字はすべて濃い色（#0B0F12）で、4 色どの背景でも 4.5:1 以上。
// 数値・ひとことは公式データ（4 段階・推定人数・予報）からだけ作る。
import type { AreaNow } from '../../shared/types.ts';
import type { AreaMeta } from '../../shared/areas.ts';
import { LEVELS } from './levels.ts';
import { hourCells, type HourCell } from './data.ts';
import { fmtApprox, fmtHM, kstDay, kstHour } from './format.ts';
import { t } from '../i18n/index.ts';

export const CARD_W = 1080;
export const CARD_H = 1350;
const FONT = '"Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
/** 文字色。最も暗い背景 #D86B63 の上でも 4.7:1 */
const INK = '#0B0F12';
const X = 80;

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** 幅に収まるまで文字を小さくする */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight: number, min: number) {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxW || s <= min) return s;
    s -= 4;
  }
}

/** 折り返して最大 maxLines 行。入りきらない時は「。」「、」の後で優先して切り、無理なら文字単位 */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  if (ctx.measureText(text).width <= maxW) return [text];
  for (const mark of ['。', '、']) {
    const i = text.lastIndexOf(mark, text.length - 2);
    if (i > 0) {
      const a = text.slice(0, i + 1);
      const b = text.slice(i + 1);
      if (ctx.measureText(a).width <= maxW && ctx.measureText(b).width <= maxW) return [a, b];
    }
  }
  const lines: string[] = [];
  let cur = '';
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      lines.push(cur);
      cur = '';
      if (lines.length === maxLines) break;
    }
    cur += ch;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

/** 「翌2時」など（いまの日付が基準） */
const hourLabel = (ms: number, now: number) => `${kstDay(ms) > kstDay(now) ? t('time.nextDay') : ''}${kstHour(ms)}`;

/**
 * 自動のひとこと（データからだけ作る）。
 * 混雑・やや混雑: 予報で初めて「ふつう」以下になる時刻を添える（無ければ省く）
 */
export function shareLine(name: string, cells: HourCell[], now: number): string {
  const lvl = cells[0]?.lvl;
  if (lvl === 0) return t('share.line.0', { name });
  if (lvl === 1) return t('share.line.1', { name });
  const calm = cells.slice(1).find((c) => c.kind === 'fc' && c.lvl !== null && c.lvl <= 1);
  return calm ? t('share.line.busyUntil', { name, h: hourLabel(calm.t, now) }) : t('share.line.busy', { name });
}

export interface CardInput {
  area: AreaNow;
  meta: AreaMeta;
  regionLabel: string;
  /** 同じエリアタブで、いま「ゆったり」の場所（定番順で最初の 1 か所）。無ければ省く */
  nearCalm?: string;
  now: number;
}

export async function renderShareCard({ area, meta, regionLabel, nearCalm, now }: CardInput): Promise<Blob> {
  const l = LEVELS[area.lvl];
  const cells = hourCells(area, now);
  const line = shareLine(meta.short, cells, now);
  const glyphs = meta.short + meta.yomi + regionLabel + line + (nearCalm ?? '') + LEVELS.map((x) => x.label + x.short).join('') + t('share.near') + t('share.bandTitle') + t('pop.label') + t('source.full') + '0123456789約〜万人時点のデータ翌いま.:';
  await Promise.all([700, 400].map((w) => document.fonts.load(`${w} 48px "Noto Sans JP"`, glyphs))).catch(() => {});

  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const ctx = c.getContext('2d')!;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = l.color;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = INK;
  const W = CARD_W - X * 2;

  // アプリ名・エリア
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(t('app.name'), X, 104);
  ctx.font = `400 32px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(regionLabel, CARD_W - X, 104);
  ctx.textAlign = 'left';

  // 場所の名前（大きく）と読み
  const ns = fit(ctx, meta.short, W, 104, 700, 56);
  ctx.font = `700 ${ns}px ${FONT}`;
  ctx.fillText(meta.short, X, 250);
  if (meta.yomi) {
    ctx.font = `400 34px ${FONT}`;
    ctx.fillText(meta.yomi, X, 306);
  }

  // 大きな記号 + ラベル
  ctx.font = `700 200px ${FONT}`;
  ctx.fillText(l.short, X - 8, 540);
  const sw = ctx.measureText(l.short).width;
  const ls = fit(ctx, l.label, W - sw - 40, 120, 700, 64);
  ctx.font = `700 ${ls}px ${FONT}`;
  ctx.fillText(l.label, X + sw + 32, 516);

  // 推定人数
  ctx.font = `400 34px ${FONT}`;
  ctx.fillText(t('pop.label'), X, 620);
  const pw = ctx.measureText(t('pop.label')).width;
  ctx.font = `700 52px ${FONT}`;
  ctx.fillText(fmtApprox(area.min, area.max), X + pw + 20, 620);

  // ひとこと
  ctx.font = `700 46px ${FONT}`;
  wrap(ctx, line, W, 2).forEach((s, i) => ctx.fillText(s, X, 716 + i * 62));

  // 12 時間の色の帯（白い板の上に。データの無い時間は点線の枠だけ）
  const PY = 830;
  const PH = 200;
  ctx.fillStyle = '#FFFFFF';
  rr(ctx, X - 24, PY, W + 48, PH, 16);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText(t('share.bandTitle'), X, PY + 50);
  const gap = 8;
  const cw = (W - gap * (cells.length - 1)) / cells.length;
  cells.forEach((cell, i) => {
    const cx = X + i * (cw + gap);
    const cy = PY + 76;
    rr(ctx, cx, cy, cw, 60, 6);
    if (cell.lvl !== null) {
      ctx.fillStyle = LEVELS[cell.lvl].color;
      ctx.fill();
      ctx.strokeStyle = i === 0 ? INK : 'rgba(11,15,18,0.35)';
      ctx.lineWidth = i === 0 ? 4 : 2;
      ctx.setLineDash([]);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(11,15,18,0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = INK;
    ctx.font = `${i === 0 ? 700 : 400} 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(i === 0 ? t('time.now') : hourLabel(cell.t, now), cx + cw / 2, cy + 100);
    ctx.textAlign = 'left';
  });

  // 近くでゆったり
  ctx.fillStyle = INK;
  if (nearCalm) {
    const s = `${t('share.near')}${nearCalm} ${LEVELS[0].short}`;
    ctx.font = `700 ${fit(ctx, s, W, 40, 700, 28)}px ${FONT}`;
    ctx.fillText(s, X, 1106);
  }

  // 下: データの時刻・サイト・出典
  ctx.fillRect(X, 1160, W, 2);
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(t('time.atPointNow', { hm: fmtHM(area.t) }), X, 1220);
  ctx.textAlign = 'right';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(t('share.site'), CARD_W - X, 1220);
  ctx.textAlign = 'left';
  ctx.font = `400 24px ${FONT}`;
  ctx.fillText(t('source.full'), X, 1272, W);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
}

export function downloadImage(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Web Share API で画像と URL を共有できるか（できなければ画像の保存にする） */
export function canShareImage(): boolean {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/** 共有する。'shared' / 'cancelled' / 'saved'（共有できず保存した） */
export async function shareOrSave(blob: Blob, filename: string, url: string, title: string): Promise<'shared' | 'cancelled' | 'saved'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], url, title });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  downloadImage(blob, filename);
  return 'saved';
}
