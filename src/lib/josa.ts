// 「〜으로 / 〜로」の選び分け: 最後の音にパッチムがあれば 으로、無いか ㄹ パッチムなら 로。
// 名前が英字・数字で終わる場合は、その読み（韓国語）の最後の音で決める。

// 英字の韓国語読みのパッチム（L=엘・R=알 は ㄹ、M=엠 は ㅁ、N=엔 は ㄴ。それ以外は母音で終わる）
const LATIN: Record<string, 'none' | 'rieul' | 'other'> = { L: 'rieul', R: 'rieul', M: 'other', N: 'other' };
// 数字の読み: 0 영 1 일 2 이 3 삼 4 사 5 오 6 육 7 칠 8 팔 9 구
const DIGIT: ('none' | 'rieul' | 'other')[] = ['other', 'rieul', 'none', 'other', 'none', 'none', 'other', 'rieul', 'rieul', 'none'];

export function lastSound(name: string): 'none' | 'rieul' | 'other' | null {
  const s = name.replace(/[\s)）\].·・]+$/u, '');
  const c = s.at(-1);
  if (!c) return null;
  const code = c.charCodeAt(0) - 0xac00;
  if (code >= 0 && code <= 11171) {
    const jong = code % 28;
    return jong === 0 ? 'none' : jong === 8 ? 'rieul' : 'other';
  }
  if (/[0-9]/.test(c)) return DIGIT[Number(c)];
  if (/[A-Za-z]/.test(c)) return LATIN[c.toUpperCase()] ?? 'none';
  return null;
}

/** 으로 / 로（判定できなければ 으로 … ではなく null） */
export function euro(name: string): '으로' | '로' | null {
  const s = lastSound(name);
  if (s === null) return null;
  return s === 'other' ? '으로' : '로';
}
