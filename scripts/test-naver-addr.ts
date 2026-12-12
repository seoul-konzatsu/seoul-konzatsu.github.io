// NAVER Map 共有テキスト → 韓国語住所 の変換テスト。
//
//   node scripts/test-naver-addr.ts
//
// 1) 必須テスト（期待値つき）と、変換してはいけない入力のテスト
// 2) 法定洞 全件の「韓国語 → 漢字で書いたと仮定 → 逆変換」カバレッジ
//    実際の漢字表記の一覧は無いので、各音節を「その音で読む漢字」のどれで書いても良いとして数える。
//    - 必ず一意: その音で読むどの漢字で書いても、結果がその法定洞 1 つに決まる
//    - 一意にできる: 少なくとも 1 通りの書き方で 1 つに決まる（どの漢字でも書けない音節があれば不可）
//    data-src/hanja/khangul.tsv があれば、KS X 1001（韓国の常用 4,888 字）だけで書いた場合も数える。
import { existsSync, readFileSync } from 'node:fs';
import { GU, READINGS } from '../shared/addr-data.ts';
import { convertShared, kanjiNumber } from '../shared/naver-addr.ts';

let failed = 0;
const check = (label: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) failed++;
};

// ---------- 1) 必須テスト ----------
console.log('== 必須テスト ==');
const must: [string, string][] = [
  ['ソウル特別市 中区 明洞一街 54-6', '서울특별시 중구 명동1가 54-6'],
  ['ソウル特別市 江西区 塩倉洞 259-2', '서울특별시 강서구 염창동 259-2'],
  ['ソウル特別市 冠岳区 新林洞 1413-17', '서울특별시 관악구 신림동 1413-17'],
  ['ソウル特別市 冠岳区 新林洞 1409-10', '서울특별시 관악구 신림동 1409-10'],
];
for (const [input, want] of must) {
  const r = convertShared(input);
  check(input, r.ok && r.address === want, r.ok ? `→ ${r.address}` : `→ 失敗(${r.reason})`);
}

console.log('== 共有テキスト全体（実際のサンプル） ==');
{
  const r = convertShared('[NAVER マップ]\nミソン屋\nソウル特別市 中区 明洞一街 54-6\nhttps://naver.me/5OlYS9I0');
  check('住所', r.ok && r.address === '서울특별시 중구 명동1가 54-6', r.ok ? r.address : r.reason);
  check('店名は日本語のまま', r.nameJa === 'ミソン屋', r.nameJa);
  check('リンクは保存用に取り出すだけ', r.link === 'https://naver.me/5OlYS9I0', r.link);
}

console.log('== 表記ゆれ ==');
const variants: [string, string][] = [
  ['ソウル特別市　中区　明洞１街　５４－６', '서울특별시 중구 명동1가 54-6'], // 全角
  ['ソウル特別市 中区 明洞 一街 54-6', '서울특별시 중구 명동1가 54-6'], // 洞と街の間に空白
  ['ソウル特別市 中区 明洞1街 54-6番地', '서울특별시 중구 명동1가 54-6'],
  ['ソウル特別市 中區 明洞一街 54', '서울특별시 중구 명동1가 54'], // 旧字体の區、番地の枝番なし
  ['ソウル特別市 江西区 塩倉洞', '서울특별시 강서구 염창동'], // 番地なし
  ['서울특별시 중구 명동1가 54-6', '서울특별시 중구 명동1가 54-6'], // 韓国語のまま
];
for (const [input, want] of variants) {
  const r = convertShared(input);
  check(input, r.ok && r.address === want, r.ok ? `→ ${r.address}` : `→ 失敗(${r.reason})`);
}

console.log('== 変換してはいけない入力（結果を出さないこと） ==');
const mustFail: [string, string][] = [
  ['', 'empty'],
  ['ミソン屋', 'noAddress'],
  ['釜山広域市 中区 南浦洞一街 1', 'notSeoul'],
  ['ソウル特別市 中区 Myeongdong 8-gil 27', 'roadName'],
  ['ソウル特別市 東京区 明洞一街 54-6', 'gu'], // 存在しない区
  ['ソウル特別市 中区 明洞九街 1', 'dong'], // 明洞9가 は無い
  ['ソウル特別市 中区 新林洞 1', 'dong'], // 新林洞は冠岳区。中区には無い
  ['ソウル特別市 中区 明洞一街 54-6 2階', 'format'],
];
for (const [input, reason] of mustFail) {
  const r = convertShared(input);
  check(`${input || '(空)'}`, !r.ok && r.reason === reason, r.ok ? `→ 誤って ${r.address}` : `→ ${r.reason}`);
}
check('漢数字 十一 = 11', kanjiNumber('十一') === 11);
check('漢数字 二十 = 20', kanjiNumber('二十') === 20);
check('漢数字 一十 は読まない', kanjiNumber('一十') === null);
check('漢数字 一〜九・十', [...'一二三四五六七八九十'].map(kanjiNumber).join(',') === '1,2,3,4,5,6,7,8,9,10');

// ---------- 2) 逆変換カバレッジ ----------
const BY_CHAR = new Map<string, Set<string>>();
for (const [r, cs] of Object.entries(READINGS)) for (const c of cs) (BY_CHAR.get(c) ?? BY_CHAR.set(c, new Set()).get(c)!).add(r);

// KS X 1001 の字（kHangul の出典 0）。元データがあるときだけ
const ksx = new Map<string, Set<string>>(); // 音 → KS X 1001 でその音を持つ字
const ksxPath = 'data-src/hanja/khangul.tsv';
if (existsSync(ksxPath)) {
  for (const line of readFileSync(ksxPath, 'utf8').split(/\r?\n/)) {
    const [u, f, v] = line.split('\t');
    if (f !== 'kHangul') continue;
    const c = String.fromCodePoint(parseInt(u.slice(2), 16));
    for (const part of v.split(' ')) {
      const [r, src] = part.split(':');
      if (src.includes('0')) (ksx.get(r) ?? ksx.set(r, new Set()).get(r)!).add(c);
    }
  }
}

type Tier = (syllable: string) => string[];
const allChars: Tier = (s) => [...(READINGS[s] ?? '')];
const ksxChars: Tier = (s) => [...(ksx.get(s) ?? [])];

/** name をその仲間（同じ形の候補）と区別できるか */
function judge(name: string, rivals: string[], tier: Tier): { always: boolean; possible: boolean } {
  const A = [...name];
  const H = A.map((s) => (/[가-힣]/.test(s) ? tier(s) : []));
  if (H.some((h) => h.length === 0)) return { always: false, possible: false };
  const others = rivals.filter((b) => b !== name && [...b].length === A.length).map((b) => [...b]);
  // 位置 i で字 c を選んだとき、ライバル B が消えるか（B_i を c が読めない）
  const kills = H.map((h, i) => {
    const sets = new Map<string, number[]>();
    for (const c of h) {
      const rs = BY_CHAR.get(c) ?? new Set();
      const k = others.map((b, j) => (rs.has(b[i]) ? -1 : j)).filter((j) => j >= 0);
      sets.set(k.join(','), k);
    }
    return [...sets.values()];
  });
  // 必ず一意 = どのライバルも、全位置で「読める字がある」わけではない
  const always = others.every((b, j) => kills.some((ks) => ks.every((k) => k.includes(j))));
  // 一意にできる = 各位置で字を 1 つずつ選び、全ライバルを消せる
  const need = others.length;
  const dfs = (i: number, gone: Set<number>): boolean => {
    if (gone.size === need) return true;
    if (i === kills.length) return false;
    for (const k of kills[i]) {
      const next = new Set(gone);
      for (const j of k) next.add(j);
      if (dfs(i + 1, next)) return true;
    }
    return false;
  };
  return { always, possible: dfs(0, new Set()) };
}

function coverage(tier: Tier, label: string) {
  // 区
  const guBases = Object.keys(GU).map((g) => g.slice(0, -1));
  let guAlways = 0, guPossible = 0;
  for (const g of guBases) {
    const r = judge(g, guBases, tier);
    if (r.always) guAlways++;
    if (r.possible) guPossible++;
  }
  // 法定洞（同じ区・同じ末尾の形の中で区別できるか）
  let total = 0, always = 0, possible = 0;
  const notPossible: string[] = [], notAlways: string[] = [];
  for (const [gu, dongs] of Object.entries(GU)) {
    for (const d of dongs) {
      total++;
      const tail = /\d+[가동]$/.exec(d)?.[0] ?? '';
      const base = tail ? d.slice(0, -tail.length) : d;
      const rivals = dongs.filter((x) => (tail ? x.endsWith(tail) && /\D\d+[가동]$/.test(x) : !/\d/.test(x))).map((x) => (tail ? x.slice(0, -tail.length) : x));
      const r = judge(base, rivals, tier);
      if (r.always) always++;
      else notAlways.push(`${gu} ${d}`);
      if (r.possible) possible++;
      else notPossible.push(`${gu} ${d}`);
    }
  }
  const pct = (n: number, d: number) => `${n}/${d} (${((n / d) * 100).toFixed(1)}%)`;
  console.log(`\n== 逆変換カバレッジ: ${label} ==`);
  console.log(`区      必ず一意 ${pct(guAlways, guBases.length)} / 一意にできる ${pct(guPossible, guBases.length)}`);
  console.log(`法定洞  必ず一意 ${pct(always, total)} / 一意にできる ${pct(possible, total)}`);
  if (notPossible.length) console.log(`  一意にできない: ${notPossible.join('、')}`);
  console.log(`  候補が重なりうる（書き方しだいで「変換できませんでした」）例: ${notAlways.slice(0, 12).join('、')}${notAlways.length > 12 ? ` ほか ${notAlways.length - 12}` : ''}`);
}

// 判定そのものの確認:
//  - 동/통: 洞 は両方に読めるので「必ず一意」ではない。東（동だけ）で書けば一意にできる
//  - 락/낙: 頭音法則で ㄹ の字はすべて ㄴ にも読むので区別できない（同じ区にあれば必ず「変換できませんでした」）
{
  const r = judge('동', ['동', '통'], allChars);
  check('判定の自己確認: 동/통 は重なりうるが一意にもできる', !r.always && r.possible, JSON.stringify(r));
  const r1 = judge('락', ['락', '낙'], allChars);
  check('判定の自己確認: 락/낙 は区別できない', !r1.always && !r1.possible, JSON.stringify(r1));
  const r2 = judge('명', ['명', '신'], allChars);
  check('判定の自己確認: 명/신 は重ならない', r2.always && r2.possible, JSON.stringify(r2));
}

coverage(allChars, 'Unihan で音のある全漢字');
if (ksx.size) coverage(ksxChars, 'KS X 1001 の漢字だけ（韓国の地名で普通に使う範囲）');
else console.log('\n(data-src/hanja/khangul.tsv が無いので KS X 1001 版は省略)');

// ---------- 3) 実際の変換関数で往復（漢字で書いた住所を作って convertShared に通す） ----------
const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const kanjiNum = (n: number) => (n >= 10 ? (n >= 20 ? NUM[Math.floor(n / 10)] : '') + '十' + NUM[n % 10] : NUM[n]);
let seed = 12345;
const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
function write(name: string, tier: Tier, pick: 'first' | 'random'): string | null {
  let out = '';
  for (const s of name) {
    const cs = tier(s);
    if (!cs.length) return null;
    out += pick === 'first' ? cs[0] : cs[rand(cs.length)];
  }
  return out;
}
function roundTrip(tier: Tier, label: string, pick: 'first' | 'random', times = 1) {
  let total = 0, ok = 0, unwritable = 0, wrong = 0;
  const fails: string[] = [];
  for (const [gu, dongs] of Object.entries(GU)) {
    for (const d of dongs) {
      for (let t = 0; t < times; t++) {
        total++;
        const tail = /(\d+)([가동])$/.exec(d);
        const base = tail ? d.slice(0, -tail[0].length) : d;
        const g = write(gu.slice(0, -1), tier, pick);
        const b = write(base, tier, pick);
        if (!g || !b) {
          unwritable++;
          continue;
        }
        const ja = `ソウル特別市 ${g}区 ${b}${tail ? kanjiNum(Number(tail[1])) + (tail[2] === '가' ? '街' : '洞') : ''} 12-3`;
        const r = convertShared(ja);
        const want = `서울특별시 ${gu} ${d} 12-3`;
        if (r.ok && r.address === want) ok++;
        else {
          if (r.ok) wrong++; // 違う住所を出した（あってはならない）
          if (fails.length < 8) fails.push(`${ja} → ${r.ok ? r.address : r.reason}`);
        }
      }
    }
  }
  const pct = (n: number) => `${n}/${total} (${((n / total) * 100).toFixed(1)}%)`;
  console.log(`\n== 往復（実際の変換関数）: ${label} ==`);
  console.log(`正しく変換 ${pct(ok)} / 漢字で書けない ${unwritable} / 違う住所を出した ${wrong}`);
  for (const f of fails) console.log('  ' + f);
  check(`往復で違う住所を出さない（${label}）`, wrong === 0);
}
roundTrip(allChars, '各音節を最初の漢字で', 'first');
roundTrip(allChars, '各音節をランダムな漢字で ×20', 'random', 20);
if (ksx.size) roundTrip(ksxChars, 'KS X 1001 の漢字からランダム ×20', 'random', 20);

console.log(`\n${failed ? `FAIL ${failed} 件` : 'すべて PASS'}`);
process.exit(failed ? 1 : 0);
