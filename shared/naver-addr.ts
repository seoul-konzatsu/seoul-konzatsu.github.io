// NAVER Map（日本語版）の「共有」テキスト → 韓国語の地番住所。
// すべて端末の中で処理する（ネットワークは使わない）。
//
// 例:
//   [NAVER マップ]
//   ミソン屋
//   ソウル特別市 中区 明洞一街 54-6
//   https://naver.me/5OlYS9I0
//   → 서울특별시 중구 명동1가 54-6
//
// 方針: 漢字の音の組み合わせのうち、公式の法定洞一覧（公共データポータル「국토교통부_전국 법정동」）にあるものだけを採る。
// 一覧にないとき・候補が 2 つ以上のときは「変換できない」とし、推測した結果は返さない。
import { GU, READINGS } from './addr-data.ts';

export type FailReason =
  | 'empty' // 何も貼られていない
  | 'noAddress' // 住所の行が見つからない
  | 'notSeoul' // ソウル以外
  | 'roadName' // 道路名住所（英語表記）: 未対応
  | 'gu' // 区が一覧にない
  | 'guMany' // 区の候補が 2 つ以上
  | 'dong' // 洞が一覧にない
  | 'dongMany' // 洞の候補が 2 つ以上
  | 'format'; // 番地の形が想定外

export interface Shared {
  /** 店名など（日本語訳のまま。韓国語に戻さない） */
  nameJa: string;
  /** naver.me の短縮リンク（保存するだけ。開かない・取りに行かない） */
  link: string;
  /** 住所の行（貼られたまま） */
  addressJa: string;
}

export type Converted =
  | ({ ok: true; address: string; gu: string; dong: string; lot: string } & Shared)
  | ({ ok: false; reason: FailReason } & Shared);

/** 字 → 音の並び */
const BY_CHAR: Map<string, string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const [r, cs] of Object.entries(READINGS)) for (const c of cs) (m.get(c) ?? m.set(c, []).get(c)!).push(r);
  return m;
})();

const HANGUL = /^[가-힣]$/;
const LINK = /^https:\/\/naver\.me\/[A-Za-z0-9]{4,16}$/;
const HEADER = /^\[?\s*NAVER\s*(マップ|Map|지도|MAP)\s*\]?$/i;
const CITY = /^(ソウル特別市|ソウル市|ソウル|서울특별시|서울시|서울)$/;
const OTHER_CITY = /(特別市|広域市|特別自治市|特別自治道|道|市|특별시|광역시|특별자치|도)$/;
const NUM_KANJI: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

/** 漢数字（1〜99）→ 数。読めなければ null */
export function kanjiNumber(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s);
  if (s.length === 1 && NUM_KANJI[s]) return NUM_KANJI[s];
  const m = /^([二三四五六七八九])?十([一二三四五六七八九])?$/.exec(s);
  if (!m) return null;
  return (m[1] ? NUM_KANJI[m[1]] : 1) * 10 + (m[2] ? NUM_KANJI[m[2]] : 0);
}

/**
 * 漢字の並びの読みのうち、targets（韓国語名の一覧）にあるものを全部返す。
 * ハングルはそのまま。音の分からない字が 1 つでもあれば []。
 */
export function readAs(text: string, targets: readonly string[]): string[] {
  const chars = [...text];
  const want = new Set(targets.filter((t) => [...t].length === chars.length));
  const prefix = new Set<string>();
  for (const t of want) for (let i = 1; i <= t.length; i++) prefix.add(t.slice(0, i));
  const found = new Set<string>();
  const walk = (i: number, acc: string) => {
    if (i === chars.length) {
      if (want.has(acc)) found.add(acc);
      return;
    }
    const c = chars[i];
    const options = HANGUL.test(c) ? [c] : (BY_CHAR.get(c) ?? []);
    for (const r of options) if (prefix.has(acc + r)) walk(i + 1, acc + r);
  };
  walk(0, '');
  return [...found];
}

/** 区（「中区」「중구」）→ 韓国語の区名の候補 */
export function guCandidates(token: string): string[] {
  const m = /^(.+?)(区|區|구)$/.exec(token);
  if (!m) return [];
  const names = Object.keys(GU).map((g) => g.slice(0, -1));
  return readAs(m[1], names).map((g) => g + '구');
}

/** 洞（「明洞一街」「上道一洞」「塩倉洞」）→ その区の法定洞の候補 */
export function dongCandidates(gu: string, token: string): string[] {
  const dongs = GU[gu] ?? [];
  // 末尾の「一街」「1가」「一洞」（数字つき）
  const m = /^(.+?)([一二三四五六七八九十]+|\d+)(街|가|洞|동)$/.exec(token);
  if (m) {
    const n = kanjiNumber(m[2]);
    if (n !== null) {
      const tail = `${n}${m[3] === '街' || m[3] === '가' ? '가' : '동'}`;
      const bases = dongs.filter((d) => d.endsWith(tail) && /\D\d+[가동]$/.test(d)).map((d) => d.slice(0, -tail.length));
      return readAs(m[1], bases).map((b) => b + tail);
    }
  }
  return readAs(token, dongs.filter((d) => !/\d/.test(d)));
}

/** 共有テキストを行に分ける（店名・住所・リンク） */
export function splitShared(text: string): Shared {
  const lines = text
    .normalize('NFKC')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .filter((l) => !HEADER.test(l));
  const link = lines.find((l) => LINK.test(l)) ?? '';
  const rest = lines.filter((l) => !/^https?:\/\//i.test(l));
  // 住所の行: 1 語目が都市名（ソウル…／〇〇市・道）、2 語目が区・郡・市
  const isAddr = (l: string) => {
    const [first, second = ''] = l.split(' ');
    return (CITY.test(first) || OTHER_CITY.test(first)) && /(区|區|구|郡|군|市|시)$/.test(second);
  };
  const addressJa = rest.find(isAddr) ?? '';
  const nameJa = rest.find((l) => l !== addressJa) ?? '';
  return { nameJa: nameJa.slice(0, 60), link, addressJa };
}

/** 共有テキスト（または住所だけ）→ 韓国語の住所 */
export function convertShared(text: string): Converted {
  const s = splitShared(text);
  const fail = (reason: FailReason): Converted => ({ ok: false, reason, ...s });
  if (!text.trim()) return fail('empty');
  if (!s.addressJa) return fail('noAddress');
  const tokens = s.addressJa.split(' ');
  if (!CITY.test(tokens[0])) return fail('notSeoul');
  if (/[A-Za-z]/.test(s.addressJa)) return fail('roadName');

  const gus = guCandidates(tokens[1] ?? '');
  if (gus.length === 0) return fail('gu');
  if (gus.length > 1) return fail('guMany');
  const gu = gus[0];

  // 残り: 洞（1 語以上）+ 番地（任意: 「54-6」「山 12-3」「54-6番地」）
  const rest = tokens.slice(2).map((t) => t.replace(/(\d)[‐‑‒–—―−ー－](?=\d)/g, '$1-'));
  const isLot = (t: string) => /^(山|산)$/.test(t) || /^(山|산)?\d+(-\d+)?(番地|番|번지)?$/.test(t);
  const dongToks: string[] = [];
  while (rest.length && !isLot(rest[0])) dongToks.push(rest.shift()!);
  const lotText = rest.join(' ');
  const lot = /^((?:山|산)\s?)?(\d+(?:-\d+)?)(?:番地|番|번지)?$/.exec(lotText);
  if (lotText && !lot) return fail('format');
  if (!dongToks.length) return fail('dong');

  const dongs = dongCandidates(gu, dongToks.join(''));
  if (dongs.length === 0) return fail('dong');
  if (dongs.length > 1) return fail('dongMany');
  const dong = dongs[0];
  const lotKo = lot ? (lot[1] ? '산' : '') + lot[2] : '';
  return { ok: true, address: `서울특별시 ${gu} ${dong}${lotKo ? ' ' + lotKo : ''}`, gu, dong, lot: lotKo, ...s };
}
