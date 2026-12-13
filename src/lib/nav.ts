// ハッシュルーティング（GitHub Pages でもそのまま動くように #/ を使う）
export type Route =
  | { name: 'home' }
  | { name: 'map' }
  | { name: 'area'; code: string }
  | { name: 'share'; code: string }
  | { name: 'taxiPlace'; id: string }
  | { name: 'my' }
  | { name: 'naverPaste' }
  | { name: 'licenses' }
  | { name: 'toilet' };

const isCode = (s?: string) => !!s && /^POI\d{3}$/.test(s);
const isId = (s?: string) => !!s && /^[a-z0-9]{6,20}$/.test(s);

export function parseHash(hash = location.hash): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [seg, a, b] = path.split('/');
  if (seg === 'map') return { name: 'map' };
  if (seg === 'licenses') return { name: 'licenses' };
  if (seg === 'toilet') return { name: 'toilet' };
  if (seg === 'a' && isCode(a)) return { name: 'area', code: a };
  if (seg === 'share' && isCode(a)) return { name: 'share', code: a };
  // 旧 URL: 121 か所の「韓国語で見せる」は廃止。詳細画面を開く
  if (seg === 'taxi' && isCode(a)) return { name: 'area', code: a };
  if (seg === 'taxi' && a === 'p' && isId(b)) return { name: 'taxiPlace', id: b };
  // 登録は NAVER Map からの貼り付けだけ。旧 URL（#/my/new）も貼り付け画面へ
  // 旧「ホテルへ」タブの URL（#/my/naver?hotel=1）はマイ行き先へ（ホテルはそこにいちばん上に出る）
  if (seg === 'my' && a === 'naver' && new URLSearchParams(query).get('hotel') === '1') return { name: 'my' };
  if (seg === 'my' && (a === 'naver' || a === 'new')) return { name: 'naverPaste' };
  if (seg === 'my') return { name: 'my' };
  return { name: 'home' };
}

/** アプリ内で何回画面遷移したか（戻るボタンを history.back にするか判定） */
let depth = 0;
export const countNav = () => depth++;

export function goBack() {
  if (depth > 0) history.back();
  else location.hash = '#/';
}

/** 履歴を増やさずに移動（フォーム保存後など） */
export function replaceTo(hash: string) {
  history.replaceState(null, '', hash);
  dispatchEvent(new HashChangeEvent('hashchange'));
}
